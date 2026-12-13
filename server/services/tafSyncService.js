const axios = require('axios');
const pool = require('../db');
const { formatTanggalUtc, formatJamUtc } = require('./tafVerificationEngine');

async function getTafWebhookUrl() {
  try {
    const { rows } = await pool.query('SELECT n8n_taf_webhook_url FROM database_webhook_settings WHERE id = 1');
    if (rows.length > 0 && rows[0].n8n_taf_webhook_url) {
      return rows[0].n8n_taf_webhook_url.trim();
    }
  } catch {
    // Fallback ke env
  }
  return (process.env.N8N_TAF_WEBHOOK_URL || '').trim();
}

const TAF_SLOTS = ['00', '06', '12', '18'];

/** Buang baris header GTS ("FTID33 WATT 120500 CCA") dan tanda kutip; sandi disimpan mulai kata TAF. */
function stripTafHeader(raw) {
  let str = String(raw || '').replace(/\r/g, '').trim().replace(/^"+|"+$/g, '').trim();
  const idx = str.search(/\bTAF\b/);
  if (idx > 0) str = str.slice(idx);
  return str.trim();
}

/**
 * Tanggal & jam slot TAF dari sandi: awal masa berlaku "DDHH/DDHH".
 * Contoh: "TAF WATT 112300Z 1200/1300" (terbit 11 Des 23Z) → 2026-12-12, jam 00.
 * Bulan/tahun diambil dari tanggal terbit (fallbackDate); hari berlaku < hari terbit → bulan berikutnya.
 * TAF AMD yang berlaku di tengah slot dipetakan ke slot 6-jam yang dimuatnya (menggantikan TAF slot itu).
 */
function deriveTafSlot(sandi, fallbackDate) {
  const m = String(sandi).match(/\b(\d{2})(\d{2})(\d{2})Z\s+(\d{2})(\d{2})\/(\d{2})(\d{2})\b/);
  const base = /^\d{4}-\d{2}-\d{2}$/.test(fallbackDate || '') ? fallbackDate : null;
  if (!m || !base) return null;
  const issueDay = parseInt(m[1], 10);
  const validDay = parseInt(m[4], 10);
  const validHour = parseInt(m[5], 10);
  let [y, mo] = base.split('-').map(Number);
  // Tanggal terbit di fallbackDate bisa sedikit berbeda dari hari di sandi; pakai hari di sandi sebagai acuan.
  if (validDay < issueDay) { mo += 1; if (mo > 12) { mo = 1; y += 1; } }
  const d = new Date(Date.UTC(y, mo - 1, validDay, validHour >= 24 ? 0 : validHour));
  if (validHour >= 24) d.setUTCDate(d.getUTCDate() + 1);
  const slotHour = Math.floor(d.getUTCHours() / 6) * 6;
  return { tanggal: d.toISOString().slice(0, 10), jam: String(slotHour).padStart(2, '0') };
}

/** Urutan proses: terbit lebih awal dulu, versi koreksi (COR/AMD/CCx) sesudah aslinya → versi terakhir menang. */
function tafSortKey(item, sandi) {
  const received = Date.parse(item.received_timestamp || item.received || '') || 0;
  const issued = Date.parse(item.id || '') || Date.parse(`${item.tanggal || ''}T${String(item.jam || '00').slice(0, 5)}Z`) || 0;
  const isCorrection = /\b(COR|AMD)\b/.test(sandi) || /\bC[C-Z][A-Z]\b/.test(String(item.sandi || '').split('\n')[0]) ? 1 : 0;
  return [issued, isCorrection, received];
}

async function upsertTafItems(items, { source = 'N8N' } = {}) {
  const client = await pool.connect();
  let insertedCount = 0;
  let updatedCount = 0;

  try {
    await client.query('BEGIN');

    let skippedCount = 0;
    const prepared = items
      .map((item) => {
        const sandi = stripTafHeader(item.taf || item.sandi || item.sandi_taf);
        return { item, sandi, sortKey: tafSortKey(item, sandi) };
      })
      .sort((a, b) => a.sortKey[0] - b.sortKey[0] || a.sortKey[1] - b.sortKey[1] || a.sortKey[2] - b.sortKey[2]);

    for (const { item, sandi } of prepared) {
      const issuedDate = formatTanggalUtc(item.tanggal || item.tanggal_utc);
      // Utama: slot dari masa berlaku di sandi. Cadangan (format lama): tanggal + jam slot dari payload.
      const slot = deriveTafSlot(sandi, issuedDate) || { tanggal: issuedDate, jam: formatJamUtc(item.jam || item.jam_utc) };
      const { tanggal, jam } = slot;
      const stationMatch = sandi.match(/\bTAF(?:\s+(?:COR|AMD))?\s+([A-Z]{4})\b/);
      const station = String(item.station_icao || item.station || stationMatch?.[1] || 'WATT').trim().toUpperCase();

      if (!tanggal || !TAF_SLOTS.includes(jam) || !sandi) { skippedCount++; continue; }

      const tafKey = `${tanggal}_${jam}`;
      const existing = await client.query('SELECT id FROM database_taf WHERE taf_key = $1', [tafKey]);

      if (existing.rows.length > 0) {
        // Pertahankan forecaster_id & forecaster_name yang sudah di-assign
        await client.query(
          `UPDATE database_taf
           SET sandi_taf = $1, station_icao = $2, source = $3, updated_at = NOW()
           WHERE taf_key = $4`,
          [sandi, station, source, tafKey]
        );
        updatedCount++;
      } else {
        await client.query(
          `INSERT INTO database_taf (taf_key, tanggal_utc, jam_utc, station_icao, sandi_taf, source)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [tafKey, tanggal, jam, station, sandi, source]
        );
        insertedCount++;
      }
    }

    await client.query('COMMIT');
    return {
      fetchedCount: items.length,
      insertedCount,
      updatedCount,
      skippedCount,
      message: `Selesai: ${insertedCount} TAF baru, ${updatedCount} diperbarui${skippedCount ? `, ${skippedCount} dilewati (sandi/masa berlaku tidak terbaca)` : ''} (total payload ${items.length}).`,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function syncTafFromN8n() {
  const webhookUrl = await getTafWebhookUrl();
  if (!webhookUrl) {
    throw new Error('URL Webhook GET TAF n8n belum dikonfigurasi. Atur di Admin → Webhook Database.');
  }

  const response = await axios.get(webhookUrl, { timeout: 25000 });
  const rawData = response.data;
  const dataArray = Array.isArray(rawData)
    ? rawData
    : Array.isArray(rawData?.items)
    ? rawData.items
    : rawData
    ? [rawData]
    : [];

  return await upsertTafItems(dataArray, { source: 'N8N' });
}

module.exports = {
  upsertTafItems,
  deriveTafSlot,
  stripTafHeader,
  syncTafFromN8n,
};
