const axios = require('axios');
const pool = require('../db');
const hub = require('./realtimeHub');
const { hasVersions, NEWEST } = require('./metarVersions');
const { recentMetarErrors } = require('./metarCheck');
const { formatTanggalUtc, formatJamUtc, parseMetarRecord } = require('./tafVerificationEngine');

const DEFAULT_METAR_WEBHOOK = 'https://n8n.projecteltari.shop/webhook/gtsmetar';
/** Webhook n8n berisi semua versi METAR & SPECI dari GTS (POST { start, end }); disaring di upsertMetarItems. */
const DEFAULT_METAR_ALL_WEBHOOK = 'https://n8n.projecteltari.shop/webhook/gtsmetar-all';
const HOUR_MS = 60 * 60 * 1000;
const SLOT_MS = HOUR_MS / 2; // METAR WATT tiap 30 menit
const MIN_OFFSET = 3;
const MAX_OFFSET = 10;
const RECHECK_AFTER = [3, 7, 12, 19]; // menit setelah sync pertama

let schedulerTimer = null;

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
    metar_sync_minute_offset: parseInt(process.env.METAR_SYNC_MINUTE_OFFSET || '3', 10),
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

/** Rapikan satu item mentah menjadi laporan siap simpan; null bila tidak terbaca. */
function readReport(item) {
  const gtsId = item?.id ? String(item.id).trim() : '';
  const sandi = extractSandiLine(item?.sandi);
  if (!gtsId || !sandi) return null;

  const dataAt = toDate(item.data_timestamp);
  const rawTanggalUtc = formatTanggalUtc(dataAt ? dataAt.toISOString().slice(0, 10) : item.tanggal);
  if (!rawTanggalUtc || !/^\d{4}-\d{2}-\d{2}$/.test(rawTanggalUtc)) return null;

  const jamUtc = normalizeMetarJam(dataAt ? dataAt.toISOString().slice(11, 16) : item.jam, sandi);
  const parsed = parseMetarRecord({ tanggal_utc: rawTanggalUtc, jam_utc: jamUtc, sandi_metar: sandi });
  const tanggalUtc = parsed ? parsed.tglStr : rawTanggalUtc;
  const observedAt = parsed ? parsed.timestamp : new Date(`${tanggalUtc}T${jamUtc.slice(0, 2)}:00:00Z`);
  return {
    sandi, tanggalUtc, jamUtc, observedAt,
    key: dataAt ? `GTS_${gtsId}` : gtsId,
    stationIcao: detectStationIcao(sandi),
    reportType: /^SPECI\b/.test(sandi) ? 'SPECI' : 'METAR',
    // Webhook lama & CSV memakai jam GTS sebagai id
    slotAt: dataAt || (/^\d{4}-\d{2}-\d{2}T/.test(gtsId) ? toDate(gtsId) : null) || observedAt,
    receivedAt: toDate(item.received_timestamp),
  };
}

const isCor = (sandi) => /\bCOR\b/.test(sandi);

/** Laporan next menggantikan prev: yang terakhir diterima GTS. Tanpa waktu terima, COR tidak digantikan laporan biasa. */
function supersedes(next, prev) {
  if (next.receivedAt && prev.receivedAt && next.receivedAt.getTime() !== prev.receivedAt.getTime()) return next.receivedAt > prev.receivedAt;
  return !(isCor(prev.sandi) && !isCor(next.sandi));
}

/**
 * Simpan laporan ke Data METAR: satu baris per jam dan jenis laporan, berisi versi terakhir. Laporan yang sudah
 * dikoreksi (COR) tidak disimpan, dan bila sudah telanjur ada, isinya diganti. Observer dan sumber baris tetap.
 * Item: { id, sandi, tanggal, jam } (webhook lama/CSV/manual) atau { id, sandi, data_timestamp, received_timestamp } (GTS).
 * force: isi baru selalu menggantikan yang tersimpan (input manual petugas).
 */
async function upsertMetarItems(items, { source = 'N8N_AUTO', triggerType = 'MANUAL', triggeredBy = 'system', force = false } = {}) {
  if (!(await hasVersions())) {
    throw Object.assign(new Error('Migration 037 (versi METAR) belum dijalankan.'), { statusCode: 409 });
  }
  const latest = new Map();
  for (const item of items) {
    const r = readReport(item);
    if (!r) continue;
    const slot = `${r.stationIcao}|${r.slotAt.getTime()}|${r.reportType}`;
    if (!latest.has(slot) || supersedes(r, latest.get(slot))) latest.set(slot, r);
  }

  const client = await pool.connect();
  let insertedCount = 0;
  let correctedCount = 0;
  let sameCount = 0;
  const ids = [];

  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('database_metar'))"); // dua sync bersamaan tidak membuat baris ganda

    for (const r of latest.values()) {
      const saved = (await client.query(
        `SELECT id, sandi_metar AS sandi, received_at AS "receivedAt" FROM database_metar
          WHERE station_icao = $1 AND slot_at = $2 AND report_type = $3 ORDER BY ${NEWEST} LIMIT 1`,
        [r.stationIcao, r.slotAt, r.reportType]
      )).rows[0];

      if (saved) {
        ids.push(saved.id);
        if (sameText(saved.sandi) === sameText(r.sandi)) {
          await client.query(
            `UPDATE database_metar SET received_at = GREATEST(received_at, $1), updated_at = NOW()
              WHERE id = $2 AND $1::timestamptz IS NOT NULL AND received_at IS DISTINCT FROM GREATEST(received_at, $1)`,
            [r.receivedAt, saved.id]
          );
          sameCount++;
        } else if (force || supersedes(r, saved)) {
          await client.query(
            `UPDATE database_metar SET sandi_metar = $1, tanggal_utc = $2, jam_utc = $3, observed_at = $4,
                    received_at = COALESCE($5, received_at), updated_at = NOW() WHERE id = $6`,
            [r.sandi, r.tanggalUtc, r.jamUtc, r.observedAt, r.receivedAt, saved.id]
          );
          correctedCount++;
        } else {
          sameCount++;
        }
        continue;
      }

      // metar_key unik; dipakai laporan jam lain → diberi akhiran
      const taken = new Set((await client.query('SELECT metar_key FROM database_metar WHERE metar_key = $1 OR LEFT(metar_key, $2) = $3', [r.key, r.key.length + 1, `${r.key}#`])).rows.map((x) => x.metar_key));
      let metarKey = r.key;
      for (let n = 2; taken.has(metarKey); n += 1) metarKey = `${r.key}#${n}`;
      const { rows } = await client.query(
        `INSERT INTO database_metar (metar_key, tanggal_utc, jam_utc, station_icao, sandi_metar, observed_at, source, slot_at, received_at, report_type, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, clock_timestamp()) RETURNING id`,
        [metarKey, r.tanggalUtc, r.jamUtc, r.stationIcao, r.sandi, r.observedAt, source, r.slotAt, r.receivedAt, r.reportType]
      );
      ids.push(rows[0].id);
      insertedCount++;
    }

    const updatedCount = correctedCount + sameCount;
    const message = `Selesai: ${insertedCount} baru, ${correctedCount} diganti koreksinya, ${sameCount} sudah ada (total payload ${items.length}).`;
    await client.query(
      `INSERT INTO metar_sync_logs (trigger_type, status, fetched_count, inserted_count, updated_count, message, triggered_by)
       VALUES ($1, 'SUCCESS', $2, $3, $4, $5, $6)`,
      [triggerType, items.length, insertedCount, updatedCount, message, triggeredBy]
    );

    await client.query('COMMIT');
    if (insertedCount || correctedCount) hub.publish({ topic: 'metar' });
    return { fetchedCount: items.length, insertedCount, updatedCount, correctedCount, message, ids };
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
 * @returns {{ complete: boolean, insertedCount, updatedCount, message }} complete = dari webhook lengkap (SPECI ikut)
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

/** Menit sync pertama setelah jam METAR (00/30). METAR baru masuk GTS menit 00–03, jadi paling cepat menit 3. */
function syncMinute(settings) {
  const n = parseInt(settings.metar_sync_minute_offset ?? process.env.METAR_SYNC_MINUTE_OFFSET ?? MIN_OFFSET, 10);
  return Math.min(MAX_OFFSET, Math.max(MIN_OFFSET, Number.isFinite(n) ? n : MIN_OFFSET));
}

/** Perlu diambil lagi: METAR slot ini belum ada, atau masih ada galat yang menunggu koreksi. */
async function needsRecheck(slotMs, now) {
  const { rows } = await pool.query(
    "SELECT 1 FROM database_metar WHERE station_icao = 'WATT' AND report_type = 'METAR' AND slot_at = $1 LIMIT 1", [new Date(slotMs)]
  );
  return !rows.length || (await recentMetarErrors(now)).length > 0;
}

/**
 * Satu detak penjadwal. Tiap slot 30 menit: sync sekali di menit offset, lalu diulang menurut RECHECK_AFTER
 * hanya bila needsRecheck. state: { slot, step } = percobaan terakhir.
 */
async function schedulerTick(state, now = new Date(), sync = syncMetarFromN8n) {
  if (state.running) return false;
  state.running = true;
  try {
    const settings = await getWebhookSettings();
    if (!settings.metar_auto_sync_enabled) return false;
    const slotMs = Math.floor(now.getTime() / SLOT_MS) * SLOT_MS;
    const minute = Math.floor((now.getTime() - slotMs) / 60000);
    const offset = syncMinute(settings);
    const due = [0, ...RECHECK_AFTER].filter((m) => minute >= offset + m).length; // banyaknya percobaan yang sudah jatuh tempo
    if (state.slot !== slotMs) Object.assign(state, { slot: slotMs, step: 0 });
    if (due <= state.step) return false;
    const first = state.step === 0;
    state.step = due;
    if (!first && !(await needsRecheck(slotMs, now))) return false;
    // Tiap 6 jam diambil 48 jam ke belakang; selain itu 8 jam, cukup untuk koreksi yang terlambat.
    const full = first && now.getUTCHours() % 6 === 0 && now.getUTCMinutes() < 30;
    const res = await sync({
      triggerType: 'AUTO_CRON', triggeredBy: 'scheduler-utc',
      start: new Date(now.getTime() - (full ? 48 : 8) * HOUR_MS), end: now,
    });
    if (res.insertedCount || res.correctedCount) console.log(`✅ [METAR Scheduler] ${res.message}`);
    return true;
  } catch (err) {
    console.error('❌ [METAR Scheduler] Gagal sync METAR:', err.message);
    return false;
  } finally {
    state.running = false;
  }
}

function startMetarScheduler() {
  if (schedulerTimer) return;
  const state = { slot: null, step: 0, running: false };
  schedulerTimer = setInterval(() => schedulerTick(state), 60 * 1000);
  console.log('🛰️ METAR scheduler aktif (tiap 30 menit, mulai menit 03/33)');
}

module.exports = {
  syncMetarFromN8n,
  fetchStationMetar,
  upsertMetarItems,
  startMetarScheduler,
  schedulerTick,
};
