const axios = require('axios');
const pool = require('../db');
const { formatTanggalUtc, formatJamUtc, parseMetarRecord } = require('./tafVerificationEngine');

const DEFAULT_METAR_WEBHOOK = 'https://n8n.projecteltari.shop/webhook/gtsmetar';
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

async function upsertMetarItems(items, { source = 'N8N_AUTO', triggerType = 'MANUAL', triggeredBy = 'system' } = {}) {
  const client = await pool.connect();
  let insertedCount = 0;
  let updatedCount = 0;

  try {
    await client.query('BEGIN');

    for (const item of items) {
      const metarKey = item.id ? String(item.id).trim() : '';
      if (!metarKey) continue;

      const sandi = extractSandiLine(item.sandi);
      if (!sandi) continue;

      const rawTanggalUtc = formatTanggalUtc(item.tanggal);
      if (!rawTanggalUtc || !/^\d{4}-\d{2}-\d{2}$/.test(rawTanggalUtc)) continue;

      const jamUtc = normalizeMetarJam(item.jam, sandi);
      const stationIcao = detectStationIcao(sandi);
      const parsed = parseMetarRecord({ tanggal_utc: rawTanggalUtc, jam_utc: jamUtc, sandi_metar: sandi });
      const tanggalUtc = parsed ? parsed.tglStr : rawTanggalUtc;
      const observedAt = parsed ? parsed.timestamp : new Date(`${tanggalUtc}T${jamUtc.slice(0, 2)}:00:00Z`);

      const existing = await client.query('SELECT id FROM database_metar WHERE metar_key = $1', [metarKey]);
      if (existing.rows.length > 0) {
        await client.query(
          `UPDATE database_metar
           SET tanggal_utc = $1, jam_utc = $2, station_icao = $3, sandi_metar = $4, observed_at = $5, source = $6, updated_at = NOW()
           WHERE metar_key = $7`,
          [tanggalUtc, jamUtc, stationIcao, sandi, observedAt, source, metarKey]
        );
        updatedCount++;
      } else {
        await client.query(
          `INSERT INTO database_metar (metar_key, tanggal_utc, jam_utc, station_icao, sandi_metar, observed_at, source)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [metarKey, tanggalUtc, jamUtc, stationIcao, sandi, observedAt, source]
        );
        insertedCount++;
      }
    }

    const message = `Selesai: ${insertedCount} baru, ${updatedCount} diperbarui (total payload ${items.length}).`;
    await client.query(
      `INSERT INTO metar_sync_logs (trigger_type, status, fetched_count, inserted_count, updated_count, message, triggered_by)
       VALUES ($1, 'SUCCESS', $2, $3, $4, $5, $6)`,
      [triggerType, items.length, insertedCount, updatedCount, message, triggeredBy]
    );

    await client.query('COMMIT');
    return { fetchedCount: items.length, insertedCount, updatedCount, message };
  } catch (err) {
    await client.query('ROLLBACK');
    await pool
      .query(
        `INSERT INTO metar_sync_logs (trigger_type, status, fetched_count, inserted_count, updated_count, message, triggered_by)
         VALUES ($1, 'ERROR', $2, 0, 0, $3, $4)`,
        [triggerType, items.length, err.message, triggeredBy]
      )
      .catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function syncMetarFromN8n({ triggerType = 'MANUAL', triggeredBy = 'system' } = {}) {
  const settings = await getWebhookSettings();
  const webhookUrl = settings.n8n_metar_webhook_url || process.env.N8N_METAR_WEBHOOK_URL || DEFAULT_METAR_WEBHOOK;
  const source = triggerType === 'AUTO_CRON' ? 'N8N_AUTO' : 'N8N_MANUAL';

  try {
    const response = await axios.get(webhookUrl, { timeout: 25000 });
    const rawData = response.data;
    const dataArray = Array.isArray(rawData) ? rawData : rawData ? [rawData] : [];
    return await upsertMetarItems(dataArray, { source, triggerType, triggeredBy });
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
  upsertMetarItems,
  startMetarScheduler,
};
