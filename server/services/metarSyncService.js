const axios = require('axios');
const pool = require('../db');
const hub = require('./realtimeHub');
const { hasVersions } = require('./metarVersions');
const { formatTanggalUtc, formatJamUtc, parseMetarRecord } = require('./tafVerificationEngine');

const DEFAULT_METAR_WEBHOOK = 'https://n8n.projecteltari.shop/webhook/gtsmetar';
/** Webhook n8n berisi semua versi METAR & SPECI dari GTS (POST { start, end }). */
const DEFAULT_METAR_ALL_WEBHOOK = 'https://n8n.projecteltari.shop/webhook/gtsmetar-all';
const HOUR_MS = 60 * 60 * 1000;
const TARGET_UTC_HOURS = new Set([0, 6, 12, 18]);

let schedulerTimer = null;
let lastTriggeredSlot = null;

async function getWebhookSettings() {
  try {
    const { rows } = await pool.query('SELECT * FROM database_webhook_settings WHERE id = 1');
    if (rows.length > 0) return rows[0];
  } catch {
    // Fallback jika tabel belum ada
  }
  return {
    n8n_metar_webhook_url: process.env.N8N_METAR_WEBHOOK_URL || DEFAULT_METAR_WEBHOOK,
    metar_auto_sync_enabled: true,
    metar_sync_minute_offset: parseInt(process.env.METAR_SYNC_MINUTE_OFFSET || '2', 10),
  };
}

function extractSandiLine(rawSandi) {
  const str = rawSandi ? String(rawSandi) : '';
  const parts = str.split('\n');
  return parts.length > 1 ? parts[1].trim() : str.trim();
}

function normalizeMetarJam(rawJam, sandi) {
  if (sandi) {
    const tm = sandi.match(/\b\d{2}(\d{2})(\d{2})Z\b/);
    if (tm) return `${tm[1]}:${tm[2]}`;
  }
  const j = formatJamUtc(rawJam);
  return j ? `${j}:00` : '00:00';
}

function detectStationIcao(sandi) {
  const m = String(sandi || '').match(/\b(METAR|SPECI)\s+([A-Z]{4})\b/);
  if (m) return m[2];
  const m2 = String(sandi || '').match(/^([A-Z]{4})\s+\d{6}Z/);
  return m2 ? m2[1] : 'WATT';
}

/** Waktu ISO valid → Date; selain itu null. */
function toDate(value) {
  const ms = value ? Date.parse(value) : NaN;
  return Number.isNaN(ms) ? null : new Date(ms);
}

const sameText = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/**
 * Simpan laporan ke Data METAR. Satu baris = satu versi: laporan pada jam dan jenis yang sama dengan isi berbeda
 * (mis. COR) menjadi baris baru, sedangkan isi yang sama persis hanya melengkapi waktu terimanya.
 * Observer dan sumber baris yang sudah ada tidak diubah.
 * Item: { id, sandi, tanggal, jam } (webhook lama/CSV/manual) atau { id, sandi, data_timestamp, received_timestamp } (GTS).
 */
async function upsertMetarItems(items, { source = 'N8N_AUTO', triggerType = 'MANUAL', triggeredBy = 'system' } = {}) {
  if (!(await hasVersions())) {
    throw Object.assign(new Error('Migration 037 (versi METAR) belum dijalankan.'), { statusCode: 409 });
  }
  const client = await pool.connect();
  let insertedCount = 0;
  let updatedCount = 0;
  const ids = [];

  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('database_metar'))"); // dua sync bersamaan tidak membuat baris ganda

    for (const item of items) {
      const gtsId = item.id ? String(item.id).trim() : '';
      if (!gtsId) continue;

      const sandi = extractSandiLine(item.sandi);
      if (!sandi) continue;

      const dataAt = toDate(item.data_timestamp);
      const rawTanggalUtc = formatTanggalUtc(dataAt ? dataAt.toISOString().slice(0, 10) : item.tanggal);
      if (!rawTanggalUtc || !/^\d{4}-\d{2}-\d{2}$/.test(rawTanggalUtc)) continue;

      const jamUtc = normalizeMetarJam(dataAt ? dataAt.toISOString().slice(11, 16) : item.jam, sandi);
      const stationIcao = detectStationIcao(sandi);
      const parsed = parseMetarRecord({ tanggal_utc: rawTanggalUtc, jam_utc: jamUtc, sandi_metar: sandi });
      const tanggalUtc = parsed ? parsed.tglStr : rawTanggalUtc;
      const observedAt = parsed ? parsed.timestamp : new Date(`${tanggalUtc}T${jamUtc.slice(0, 2)}:00:00Z`);
      const reportType = /^SPECI\b/.test(sandi) ? 'SPECI' : 'METAR';
      // Webhook lama & CSV memakai jam GTS sebagai id
      const slotAt = dataAt || (/^\d{4}-\d{2}-\d{2}T/.test(gtsId) ? toDate(gtsId) : null) || observedAt;
      const receivedAt = toDate(item.received_timestamp);

      const existing = (await client.query(
        'SELECT id, sandi_metar FROM database_metar WHERE station_icao = $1 AND slot_at = $2 AND report_type = $3 ORDER BY id',
        [stationIcao, slotAt, reportType]
      )).rows;
      const same = existing.find((r) => sameText(r.sandi_metar) === sameText(sandi));
      if (same) {
        await client.query(
          `UPDATE database_metar SET received_at = GREATEST(received_at, $1), updated_at = NOW()
            WHERE id = $2 AND $1::timestamptz IS NOT NULL AND received_at IS DISTINCT FROM GREATEST(received_at, $1)`,
          [receivedAt, same.id]
        );
        ids.push(same.id);
        updatedCount++;
        continue;
      }

      // metar_key unik; versi berikutnya pada jam yang sama diberi akhiran
      const baseKey = dataAt ? `GTS_${gtsId}` : gtsId;
      const taken = new Set((await client.query('SELECT metar_key FROM database_metar WHERE metar_key = $1 OR LEFT(metar_key, $2) = $3', [baseKey, baseKey.length + 1, `${baseKey}#`])).rows.map((r) => r.metar_key));
      let metarKey = baseKey;
      for (let n = 2; taken.has(metarKey); n += 1) metarKey = `${baseKey}#${n}`;
      const { rows } = await client.query(
        `INSERT INTO database_metar (metar_key, tanggal_utc, jam_utc, station_icao, sandi_metar, observed_at, source, slot_at, received_at, report_type, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, clock_timestamp()) RETURNING id`,
        [metarKey, tanggalUtc, jamUtc, stationIcao, sandi, observedAt, source, slotAt, receivedAt, reportType]
      );
      ids.push(rows[0].id);
      insertedCount++;
    }

    const message = `Selesai: ${insertedCount} baru, ${updatedCount} sudah ada (total payload ${items.length}).`;
    await client.query(
      `INSERT INTO metar_sync_logs (trigger_type, status, fetched_count, inserted_count, updated_count, message, triggered_by)
       VALUES ($1, 'SUCCESS', $2, $3, $4, $5, $6)`,
      [triggerType, items.length, insertedCount, updatedCount, message, triggeredBy]
    );

    await client.query('COMMIT');
    hub.publish({ topic: 'metar' });
    return { fetchedCount: items.length, insertedCount, updatedCount, message, ids };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Panggil webhook lengkap untuk satu bandara (POST { start, end, icao }), urut waktu terima. */
async function postMetarWebhook({ start, end, icao }) {
  const url = process.env.N8N_METAR_ALL_WEBHOOK_URL || DEFAULT_METAR_ALL_WEBHOOK;
  const { data } = await axios.post(url, { start: start.toISOString(), end: end.toISOString(), icao }, { timeout: 60000 });
  return (Array.isArray(data) ? data : [data])
    .filter((x) => x && toDate(x.data_timestamp))
    .sort((a, b) => (Date.parse(a.received_timestamp) || 0) - (Date.parse(b.received_timestamp) || 0));
}

/** Semua versi METAR & SPECI WATT dari GTS. Webhook yang sama bisa memuat TAF atau bandara lain, jadi disaring di sini. */
async function fetchAllVersions({ start, end }) {
  return (await postMetarWebhook({ start, end, icao: 'WATT' }))
    .filter((x) => /^(METAR|SPECI)\b.*\bWATT\b/.test(extractSandiLine(x.sandi)));
}

/**
 * METAR/SPECI bandara lain langsung dari n8n, TIDAK disimpan ke database. Satu versi per jam pengamatan dan jenis
 * (yang terakhir diterima); NIL dilewati. Hasil urut dari pengamatan terbaru: [{ sandi, observedAt }].
 */
async function fetchStationMetar(icao, { start, end }) {
  if (!/^[A-Z]{4}$/.test(icao)) throw new Error('ICAO tidak valid');
  const re = new RegExp(`\\b(METAR|SPECI)\\s+(?:COR\\s+)?${icao}\\s+\\d{6}Z\\b[^=]*=?`);
  const latest = new Map();
  for (const x of await postMetarWebhook({ start, end, icao })) {
    const m = String(x.sandi || '').match(re);
    if (!m) continue;
    const sandi = m[0].replace(/\s+/g, ' ').trim();
    const iso = toDate(x.data_timestamp).toISOString();
    const parsed = parseMetarRecord({ tanggal_utc: iso.slice(0, 10), jam_utc: iso.slice(11, 13), sandi_metar: sandi });
    if (parsed) latest.set(`${m[1]}_${parsed.timestamp.toISOString()}`, { sandi, observedAt: parsed.timestamp.toISOString() });
  }
  return [...latest.values()].filter((x) => !/\bNIL\b/.test(x.sandi)).sort((a, b) => b.observedAt.localeCompare(a.observedAt));
}

/**
 * Ambil METAR dari n8n ke Data METAR. Webhook lengkap dipakai lebih dulu; bila gagal atau tidak berisi METAR,
 * dipakai webhook lama yang hanya memuat versi terakhir per jam (dua hari terakhir).
 * @returns {{ complete: boolean, insertedCount, updatedCount, message }} complete = semua versi dari GTS
 */
async function syncMetarFromN8n({ triggerType = 'MANUAL', triggeredBy = 'system', start, end } = {}) {
  const source = triggerType === 'AUTO_CRON' ? 'N8N_AUTO' : 'N8N_MANUAL';
  const range = { start: start || new Date(Date.now() - 48 * HOUR_MS), end: end || new Date() };

  try {
    const all = await fetchAllVersions(range).catch((err) => {
      console.error('[METAR] webhook lengkap gagal:', err.message);
      return [];
    });
    if (all.length) return { ...(await upsertMetarItems(all, { source, triggerType, triggeredBy })), complete: true };

    const settings = await getWebhookSettings();
    const webhookUrl = settings.n8n_metar_webhook_url || process.env.N8N_METAR_WEBHOOK_URL || DEFAULT_METAR_WEBHOOK;
    const { data } = await axios.get(webhookUrl, { timeout: 25000 });
    const items = Array.isArray(data) ? data : data ? [data] : [];
    return { ...(await upsertMetarItems(items, { source, triggerType, triggeredBy })), complete: false };
  } catch (err) {
    await pool
      .query(
        `INSERT INTO metar_sync_logs (trigger_type, status, fetched_count, inserted_count, updated_count, message, triggered_by)
         VALUES ($1, 'ERROR', 0, 0, 0, $2, $3)`,
        [triggerType, err.message, triggeredBy]
      )
      .catch(() => {});
    throw err;
  }
}

function startMetarScheduler() {
  if (schedulerTimer) return;

  schedulerTimer = setInterval(async () => {
    const settings = await getWebhookSettings();
    if (!settings.metar_auto_sync_enabled) return;

    const minuteOffset = parseInt(settings.metar_sync_minute_offset ?? process.env.METAR_SYNC_MINUTE_OFFSET ?? '2', 10);
    const now = new Date();
    const utcHour = now.getUTCHours();
    const utcMinute = now.getUTCMinutes();
    if (!TARGET_UTC_HOURS.has(utcHour) || utcMinute < minuteOffset || utcMinute > minuteOffset + 4) {
      return;
    }

    const slotKey = `${now.toISOString().slice(0, 10)}_${String(utcHour).padStart(2, '0')}`;
    if (lastTriggeredSlot === slotKey) return;
    lastTriggeredSlot = slotKey;

    console.log(`⏰ [METAR Scheduler] Menjalankan sinkronisasi otomatis jam ${String(utcHour).padStart(2, '0')}:00 UTC...`);
    try {
      const res = await syncMetarFromN8n({ triggerType: 'AUTO_CRON', triggeredBy: 'scheduler-utc' });
      console.log(`✅ [METAR Scheduler] ${res.message}`);
    } catch (err) {
      console.error(`❌ [METAR Scheduler] Gagal sync METAR:`, err.message);
    }
  }, 60 * 1000);

  console.log('🛰️ METAR 6-hourly UTC scheduler aktif (00, 06, 12, 18 UTC)');
}

module.exports = {
  syncMetarFromN8n,
  fetchStationMetar,
  upsertMetarItems,
  startMetarScheduler,
};
