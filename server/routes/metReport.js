/**
 * Met Report — laporan tidak disimpan; pengiriman WhatsApp dicatat di audit log.
 *  - /recent, /draft : alat Met Report Teks (METAR → teks laporan)
 *  - /send-wa        : kirim teks laporan ke WhatsApp lewat n8n
 *  - /preview, /pdf  : alat Met Report Generator (teks laporan petugas → dokumen A4)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { sendMetReport } = require('../services/waObserverService');
const { respondGtsError } = require('../services/gtsService');
const { metarRelation } = require('../services/metarVersions');
const { handleRouteError } = require('../utils/security');
const { buildMetReport } = require('../utils/metReport');
const { buildMetReportHtml, generatePDF } = require('../services/pdfService');

const MAX_LEN = 2000;
const MINUTE = 60000;
const SLOT = 30 * MINUTE; // METAR WATT tiap 30 menit
const GTS_DELAY = 4 * MINUTE; // METAR masuk GTS menit 00–03

// GET /api/met-report/recent — METAR/SPECI WATT terbaru di Data METAR
router.get('/recent', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT sandi_metar, observed_at FROM ${await metarRelation({ withSpeci: true })} m
        WHERE station_icao = 'WATT' AND observed_at IS NOT NULL
        ORDER BY observed_at DESC, updated_at DESC NULLS LAST, id DESC LIMIT 6`
    );
    const items = rows.map((r) => ({ sandi: r.sandi_metar.trim(), observedAt: new Date(r.observed_at).toISOString() }));
    const expected = Math.floor((Date.now() - GTS_DELAY) / SLOT) * SLOT;
    res.json({
      status: 'ok',
      items,
      expectedIso: new Date(expected).toISOString(),
      stale: !items.length || Date.parse(items[0].observedAt) < expected,
    });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat METAR terbaru');
  }
});

// POST /api/met-report/draft { sandi, refIso? } — isian laporan dari satu sandi
router.post('/draft', requireAuth, (req, res) => {
  try {
    const { sandi, refIso } = req.body || {};
    if (typeof sandi !== 'string' || !sandi.trim()) return res.status(400).json({ status: 'error', error: 'Sandi METAR wajib diisi.' });
    if (sandi.length > MAX_LEN) return res.status(400).json({ status: 'error', error: `Sandi terlalu panjang (maks. ${MAX_LEN} karakter).` });
    const nowMs = Date.now();
    const refMs = refIso ? Date.parse(refIso) : nowMs;
    if (!Number.isFinite(refMs)) return res.status(400).json({ status: 'error', error: 'Waktu acuan tidak valid.' });
    const { obsMs, ...rest } = buildMetReport(sandi, { nowMs, refMs });
    res.json({ status: 'ok', ...rest, observedAt: obsMs != null ? new Date(obsMs).toISOString() : null });
  } catch (err) {
    handleRouteError(res, err, 'Gagal membuat Met Report');
  }
});

// POST /api/met-report/send-wa { text, force? } — kirim ke WhatsApp, menunggu balasan n8n (maks. 60 detik)
router.post('/send-wa', requireAuth, async (req, res) => {
  try {
    res.json(await sendMetReport(req, { text: req.body?.text, force: req.body?.force === true }));
  } catch (err) {
    if (!respondGtsError(res, err)) handleRouteError(res, err, 'Gagal mengirim Met Report ke WhatsApp');
  }
});

// ── Dokumen ──────────────────────────────────────────────────────────────────────────────────
const TEXT_KEYS = ['icao', 'tanggal', 'jam', 'wind', 'windMax', 'windMin', 'windVar', 'vis', 'rvr', 'weather', 'cloud', 't', 'dp', 'qnh', 'qnhInch', 'qfe', 'qfeInch', 'suppl', 'trend', 'issue'];
/** Batas panjang per kolom supaya dokumen selalu muat 1 halaman; kolom lain 20 karakter. */
const MAX_FIELD = { windVar: 80, vis: 80, rvr: 80, weather: 80, cloud: 80, suppl: 200, trend: 200 };
/** Kode bandara pada nama berkas laporan bulanan (contoh petugas: MET_REPORT_ABU_020520250200). */
const FILE_CODE = { WATT: 'KOE', WATA: 'ABU' };

const badRequest = (message) => Object.assign(new Error(message), { statusCode: 400 });

async function documentData(body) {
  const input = body?.fields;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw badRequest('Isian Met Report wajib ada.');
  const fields = { jenis: input.jenis === 'SPECIAL REPORT' ? 'SPECIAL REPORT' : 'MET REPORT', cor: input.cor === true };
  for (const key of TEXT_KEYS) {
    const value = String(input[key] ?? '').trim();
    const max = MAX_FIELD[key] || 20;
    if (value.length > max) throw badRequest(`Isian "${value.slice(0, 25)}…" terlalu panjang (maks. ${max} karakter).`);
    fields[key] = value;
  }
  let observer = ''; let ttdPath = '';
  if (body.observerId != null && body.observerId !== '') {
    const id = Number(body.observerId);
    if (!Number.isInteger(id)) throw badRequest('Observer tidak valid.');
    const { rows } = await pool.query('SELECT COALESCE(display_name, username) AS name, ttd_path FROM admin_users WHERE id = $1 AND role = \'forecaster\'', [id]);
    if (!rows.length) throw badRequest('Observer tidak ditemukan.');
    observer = rows[0].name;
    if (body.useTtd === true) ttdPath = rows[0].ttd_path || '';
  }
  const stamp = `${fields.tanggal}${fields.jam}`.replace(/\D/g, '');
  const code = (FILE_CODE[fields.icao] || fields.icao).replace(/[^A-Z]/g, '');
  const fileName = [fields.jenis.replace(' ', '_'), fields.cor ? 'COR' : '', code, stamp].filter(Boolean).join('_');
  return { fields, observer, ttdPath, fileName };
}

// POST /api/met-report/preview { fields, observerId?, useTtd? } — HTML dokumen (template yang sama dengan PDF)
router.post('/preview', requireAuth, async (req, res) => {
  try {
    const data = await documentData(req.body);
    res.json({ status: 'ok', html: await buildMetReportHtml(data), fileName: `${data.fileName}.pdf` });
  } catch (err) {
    handleRouteError(res, err, 'Gagal membuat pratinjau dokumen');
  }
});

// POST /api/met-report/pdf — unduh PDF; berkas sementara langsung dihapus
router.post('/pdf', requireAuth, async (req, res) => {
  const tmp = path.join(os.tmpdir(), `met-report-${crypto.randomUUID()}.pdf`);
  try {
    const data = await documentData(req.body);
    await generatePDF(await buildMetReportHtml(data), tmp);
    const pdf = await fs.promises.readFile(tmp);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${data.fileName}.pdf"` });
    res.send(pdf);
  } catch (err) {
    handleRouteError(res, err, 'Gagal membuat PDF Met Report');
  } finally {
    fs.promises.unlink(tmp).catch(() => {});
  }
});

module.exports = router;
