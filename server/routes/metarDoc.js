/**
 * Metar Document — arsip METAR/SPECI per observer (form NO | METAR/SPECI | sandi | KIRIM VIA | PARAF).
 * Sumbernya Data METAR (versi terakhir tiap laporan; yang sudah di-COR tidak ikut). Yang belum ada diambil dari n8n; yang belum punya observer di-assign saat PDF diunduh.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { handleRouteError } = require('../utils/security');
const { hasVersions, metarRelation } = require('../services/metarVersions');
const { syncMetarFromN8n } = require('../services/metarSyncService');
const { buildMetarDocHtml, generatePDF } = require('../services/pdfService');

const HOUR = 60 * 60 * 1000;
const SLOT = HOUR / 2; // METAR WATT tiap 30 menit
const GTS_DELAY = 4 * 60 * 1000; // METAR masuk GTS menit 00–03
const MAX_RANGE = 31 * 24 * HOUR;
const MIN_GAP = 60 * 1000; // jeda pengambilan rentang yang sama ke n8n
const MONTHS = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];

const fetched = new Map(); // "start|end" → { at, promise }
const badRequest = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const dateHour = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11, 13)}.${iso.slice(14, 16)}`;

/** Rentang jam pengamatan (UTC, ujungnya ikut) + observer. */
async function readRequest(body) {
  if (!(await hasVersions())) throw badRequest('Migration 037 (versi METAR) belum dijalankan.', 409);
  const read = (v) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v || '') ? Date.parse(`${v}:00Z`) : NaN);
  const startMs = read(body?.start);
  const endMs = read(body?.end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) throw badRequest('Waktu mulai dan selesai wajib diisi.');
  if (endMs < startMs) throw badRequest('Waktu selesai harus setelah waktu mulai.');
  if (endMs - startMs > MAX_RANGE) throw badRequest('Rentang maksimal 31 hari.');
  if (startMs > Date.now()) throw badRequest('Waktu mulai belum lewat.');
  const id = Number(body.observerId);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Observer wajib dipilih.');
  const { rows } = await pool.query("SELECT id, COALESCE(display_name, username) AS name, ttd_path FROM admin_users WHERE id = $1 AND (role = 'forecaster' OR roles && ARRAY['forecaster', 'observer', 'teknisi']::text[])", [id]);
  if (!rows.length) throw badRequest('Observer tidak ditemukan.');
  return { startMs, endMs, observer: rows[0] };
}

/** Laporan pada rentang itu, urut jam pengamatan. */
async function loadRows({ startMs, endMs, observer }) {
  const { rows } = await pool.query(
    `SELECT id, sandi_metar, slot_at, received_at, report_type, observer_id, TRIM(COALESCE(observer_name, '')) AS observer_name
       FROM ${await metarRelation({ all: true })} m
      WHERE station_icao = 'WATT' AND slot_at BETWEEN $1 AND $2
      ORDER BY slot_at, COALESCE(received_at, created_at), id`,
    [new Date(startMs), new Date(endMs)]
  );
  return rows.map((r) => ({
    id: r.id,
    type: r.report_type,
    sandi: r.sandi_metar.trim(),
    slotIso: r.slot_at.toISOString(),
    receivedIso: r.received_at ? r.received_at.toISOString() : null,
    observer: r.observer_name || null,
    owner: !r.observer_name ? 'none' : (r.observer_id === observer.id || r.observer_name.toUpperCase() === observer.name.trim().toUpperCase()) ? 'self' : 'other',
  }));
}

/** Jam METAR rutin yang sudah lewat pada rentang ini. */
function expectedSlots({ startMs, endMs }) {
  const last = Math.min(endMs, Date.now() - GTS_DELAY);
  const slots = [];
  for (let t = Math.ceil(startMs / SLOT) * SLOT; t <= last; t += SLOT) slots.push(new Date(t).toISOString());
  return slots;
}

/** Perlu ke n8n bila ada jam kosong, versinya belum pasti terakhir, atau masih baru (COR/SPECI bisa menyusul). */
function needsFetch(rows, range) {
  if (Math.min(range.endMs, Date.now()) > Date.now() - 24 * HOUR) return true;
  const full = new Set(rows.filter((r) => r.receivedIso).map((r) => r.slotIso));
  return expectedSlots(range).some((iso) => !full.has(iso));
}

function fetchRange({ startMs, endMs }, actor) {
  const key = `${startMs}|${endMs}`;
  for (const [k, v] of fetched) if (Date.now() - v.at > MIN_GAP) fetched.delete(k);
  if (!fetched.has(key)) {
    const promise = syncMetarFromN8n({ triggeredBy: `Metar Doc · ${actor}`.slice(0, 100), start: new Date(startMs), end: new Date(Math.min(endMs, Date.now())) });
    promise.catch(() => fetched.delete(key));
    fetched.set(key, { at: Date.now(), promise });
  }
  return fetched.get(key).promise;
}

// POST /api/metar-doc/list { start, end (YYYY-MM-DDTHH:mm UTC), observerId }
router.post('/list', requireAuth, async (req, res) => {
  try {
    const range = await readRequest(req.body);
    let rows = await loadRows(range);
    let warning = null;
    let added = 0;
    if (needsFetch(rows, range)) {
      try {
        const result = await fetchRange(range, req.user.display_name || req.user.username);
        const before = rows.length;
        rows = await loadRows(range);
        added = Math.max(0, rows.length - before);
        if (!result.complete) warning = 'Webhook METAR lengkap di n8n tidak menjawab. Data diambil dari webhook cadangan, jadi SPECI mungkin tidak ada di daftar.';
      } catch (err) {
        console.error('[metar-doc] ambil n8n:', err.message);
        warning = 'Gagal mengambil METAR dari n8n. Yang tampil adalah data yang sudah tersimpan.';
      }
    }
    const have = new Set(rows.filter((r) => r.type === 'METAR').map((r) => r.slotIso));
    res.json({
      status: 'ok',
      observer: { id: range.observer.id, name: range.observer.name, hasTtd: Boolean(range.observer.ttd_path) },
      rows,
      added,
      missing: expectedSlots(range).filter((iso) => !have.has(iso)),
      warning,
    });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat METAR');
  }
});

// POST /api/metar-doc/pdf { start, end, observerId, ids[], via, useTtd } — assign yang belum punya observer, lalu unduh
router.post('/pdf', requireAuth, async (req, res) => {
  const tmp = path.join(os.tmpdir(), `metar-doc-${crypto.randomUUID()}.pdf`);
  try {
    const range = await readRequest(req.body);
    const ids = new Set((Array.isArray(req.body.ids) ? req.body.ids : []).map(Number));
    const via = String(req.body.via ?? '').trim();
    if (via.length > 30) throw badRequest('Isian "Kirim via" maksimal 30 karakter.');
    const rows = (await loadRows(range)).filter((r) => ids.has(r.id));
    if (!rows.length) throw badRequest('Pilih minimal satu METAR.');
    if (rows.length !== ids.size) throw badRequest('Daftar METAR sudah berubah. Tampilkan ulang daftarnya.', 409);
    if (rows.some((r) => r.owner === 'other')) throw badRequest('Ada METAR milik observer lain. Tampilkan ulang daftarnya.', 409);

    const iso = [new Date(range.startMs).toISOString(), new Date(range.endMs).toISOString()];
    const [m1, m2] = iso.map((x) => `${MONTHS[Number(x.slice(5, 7)) - 1]} ${x.slice(0, 4)}`);
    const html = await buildMetarDocHtml({
      bulan: m1 === m2 ? m1 : `${m1} – ${m2}`,
      periode: `${dateHour(iso[0])} – ${dateHour(iso[1])} UTC`,
      observer: range.observer.name,
      ttdPath: req.body.useTtd === true ? range.observer.ttd_path : '',
      via,
      rows: rows.map((r) => ({ type: r.type, text: r.sandi.replace(/^(METAR|SPECI)\s+/, '') })),
    });
    await generatePDF(html, tmp);
    const pdf = await fs.promises.readFile(tmp);

    // Assign setelah PDF jadi; bila ada yang lebih dulu di-assign orang lain, semuanya dibatalkan.
    const free = rows.filter((r) => r.owner === 'none').map((r) => r.id);
    if (free.length) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rowCount } = await client.query(
          `UPDATE database_metar SET observer_id = $1, observer_name = $2, assigned_by = $3, assigned_at = NOW(), updated_at = NOW()
            WHERE id = ANY($4::int[]) AND (observer_name IS NULL OR TRIM(observer_name) = '')`,
          [range.observer.id, range.observer.name, req.user.display_name || req.user.username, free]
        );
        if (rowCount !== free.length) throw badRequest('Sebagian METAR baru saja di-assign ke observer lain. Tampilkan ulang daftarnya.', 409);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }
    await auditLog(req, 'metar.document', { observer: range.observer.name, start: iso[0], end: iso[1], rows: rows.length, assigned: free.length });

    const stamp = (x) => x.slice(0, 16).replace(/\D/g, '');
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="METAR_WATT_${stamp(iso[0])}_${stamp(iso[1])}.pdf"` });
    res.send(pdf);
  } catch (err) {
    handleRouteError(res, err, 'Gagal membuat Metar Document');
  } finally {
    fs.promises.unlink(tmp).catch(() => {});
  }
});

module.exports = router;
