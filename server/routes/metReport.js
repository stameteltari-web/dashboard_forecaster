/**
 * Met Report — laporan disimpan di database_met_report (services/metReportStore.js).
 *  - /recent, /draft : alat Met Report Teks (METAR → teks laporan)
 *  - /send-wa        : kirim teks laporan ke WhatsApp lewat n8n
 *  - /preview, /pdf  : alat Met Report Generator (teks laporan petugas → dokumen A4)
 *  - /saved*         : laporan tersimpan dan PDF gabungan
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
const store = require('../services/metReportStore');
const { dedupeImages } = require('../utils/pdfDedupe');
const auditLog = require('../utils/auditLog');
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
    const result = await sendMetReport(req, { text: req.body?.text, force: req.body?.force === true });
    await store.markSent(req.body?.reportId, result.status);
    res.json(result);
  } catch (err) {
    if (!respondGtsError(res, err)) handleRouteError(res, err, 'Gagal mengirim Met Report ke WhatsApp');
  }
});

// ── Dokumen ──────────────────────────────────────────────────────────────────────────────────
/** Kode bandara pada nama berkas laporan bulanan (contoh petugas: MET_REPORT_ABU_020520250200). */
const FILE_CODE = { WATT: 'KOE', WATA: 'ABU' };

const badRequest = (message) => Object.assign(new Error(message), { statusCode: 400 });

async function documentData(body) {
  const fields = store.readFields(body?.fields);
  const observer = await store.readObserver(body.observerId);
  const stamp = `${fields.tanggal}${fields.jam}`.replace(/\D/g, '');
  const code = (FILE_CODE[fields.icao] || fields.icao).replace(/[^A-Z]/g, '');
  const fileName = [fields.jenis.replace(' ', '_'), fields.cor ? 'COR' : '', code, stamp].filter(Boolean).join('_');
  return { reports: [{ fields, observer: observer?.name || '', ttdPath: body.useTtd === true ? observer?.ttd_path || '' : '' }], fileName };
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

// ── Laporan tersimpan ────────────────────────────────────────────────────────────────────────
const MAX_PDF = 200; // laporan per PDF gabungan
const label = ({ fields: f }) => ({ jenis: f.jenis, cor: f.cor, icao: f.icao, waktu: `${f.tanggal} ${f.jam} UTC` });
const idOf = (v) => {
  const id = Number(v);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw badRequest('Laporan tidak valid.');
  return id;
};

// GET /api/met-report/saved?from=&to= (tanggal UTC, maks. 31 hari)
router.get('/saved', requireAuth, async (req, res) => {
  try {
    res.json({ status: 'ok', ...await store.listReports(req.query) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat Met Report');
  }
});

// POST /api/met-report/saved { fields, observerId?, force? } — 409 SUDAH_ADA bila akan menimpa laporan petugas lain atau COR
router.post('/saved', requireAuth, async (req, res) => {
  try {
    const { fields, observerId, force } = req.body || {};
    const { item, result } = await store.saveReport(req.user, { fields, observerId, force: force === true });
    if (result !== 'unchanged') await auditLog(req, 'met_report.save', { ...label(item), hasil: result, observer: item.observer?.name });
    res.json({ status: 'ok', result, item });
  } catch (err) {
    if (err.data?.code) return res.status(err.statusCode).json({ status: 'error', error: err.message, ...err.data });
    handleRouteError(res, err, 'Gagal menyimpan Met Report');
  }
});

// POST /api/met-report/saved/pdf { ids[], useTtd? } — A4 mendatar, 2 laporan per halaman, urut jam pengamatan
router.post('/saved/pdf', requireAuth, async (req, res) => {
  const tmp = path.join(os.tmpdir(), `met-report-${crypto.randomUUID()}.pdf`);
  try {
    const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(idOf))];
    if (!ids.length) throw badRequest('Pilih minimal satu laporan.');
    if (ids.length > MAX_PDF) throw badRequest(`Maksimal ${MAX_PDF} laporan per PDF. Kurangi pilihan atau rentang tanggalnya.`);
    const items = await store.getReports(ids);
    if (items.length !== ids.length) throw Object.assign(badRequest('Daftar laporan sudah berubah. Tampilkan ulang daftarnya.'), { statusCode: 409 });
    const stamp = (iso) => iso.slice(0, 16).replace(/\D/g, '');
    const icaos = [...new Set(items.map((i) => i.fields.icao))];
    const fileName = ['MET_REPORT', icaos.length === 1 ? FILE_CODE[icaos[0]] || icaos[0] : 'GABUNGAN', stamp(items[0].observedAt), stamp(items[items.length - 1].observedAt)].join('_');
    const reports = items.map((i) => ({ fields: i.fields, observer: i.observer?.name || '', ttdPath: req.body.useTtd === true ? i.ttdPath : '' }));
    await generatePDF(await buildMetReportHtml({ reports, fileName, gabungan: true }), tmp, { landscape: true });
    const pdf = await dedupeImages(await fs.promises.readFile(tmp));
    await auditLog(req, 'met_report.document', { mulai: items[0].observedAt, selesai: items[items.length - 1].observedAt, laporan: items.length });
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${fileName}.pdf"` });
    res.send(pdf);
  } catch (err) {
    handleRouteError(res, err, 'Gagal membuat PDF gabungan');
  } finally {
    fs.promises.unlink(tmp).catch(() => {});
  }
});

// DELETE /api/met-report/saved/:id — observer, pembuat, atau admin
router.delete('/saved/:id', requireAuth, async (req, res) => {
  try {
    const item = await store.deleteReport(req.user, idOf(req.params.id));
    await auditLog(req, 'met_report.delete', { ...label(item), observer: item.observer?.name });
    res.json({ status: 'ok' });
  } catch (err) {
    handleRouteError(res, err, 'Gagal menghapus Met Report');
  }
});

module.exports = router;
