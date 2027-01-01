const router = require('express').Router();
const dispatchTracker = require('../services/sosmedDispatchTracker');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { recordActivity } = require('../utils/productActivity');
const archiveService = require('../services/archiveService');
const { getProductionStatus } = require('../services/productionStatusService');
const { getObserverStatus, getObserverSummary, getObserverLog } = require('../services/observerStatusService');
const { getConfig: getProductsConfig } = require('../services/dashboardProductsService');
const { getTableForType } = require('../utils/tableHelper');
const {
  getPhenomenonRules,
  findUploadedImage,
  getUploadDir,
  removeUploadedImages,
} = require('../utils/infographicPhenomena');
const { daftarSumber, ambilGambarSumber } = require('../services/phenomenonSources');
const { requireDate, handleRouteError } = require('../utils/security');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const PizZip = require('pizzip');
const { listActiveGroups } = require('../services/infographicGroupService');
const {
  httpError,
  renderArchiveSlides,
  renderSlidesToPng,
  slideFileName,
} = require('../services/infographicRenderService');

const PHENOMENON_IMAGE_MIME = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
};
const uploadPhenomenonImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (PHENOMENON_IMAGE_MIME[(file.mimetype || '').toLowerCase()]) {
      cb(null, true);
    } else {
      const err = new Error('Format gambar harus PNG, JPG, atau WEBP');
      err.statusCode = 400;
      cb(err);
    }
  },
});

// GET /api/dashboard - Unified Archive across all 5 operational products
router.get('/', async (req, res) => {
  try {
    const [harianRes, prospekRes, bandaraRes, aeroRes, flightRes, nowcastRes, infoRes] = await Promise.all([
      pool.query(`
        SELECT
          to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
          to_char(tgl_id, 'YYYY-MM-DD') as "sortTime",
          forecaster,
          status_qc as "statusQC",
          status_sosmed as "statusSosmed",
          previews_json as "previewsJson",
          resume_url as "resumeUrl",
          pdf_file_path as "pdfFilePath",
          'Database' as "sheetSource",
          'harian' as type,
          'Harian (3 Hari)' as "subType"
        FROM database_harian
        WHERE tgl_id IS NOT NULL
        ORDER BY tgl_id DESC
      `),
      pool.query(`
        SELECT
          to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
          to_char(tgl_id, 'YYYY-MM-DD') as "sortTime",
          forecaster,
          status_qc as "statusQC",
          status_sosmed as "statusSosmed",
          previews_json as "previewsJson",
          resume_url as "resumeUrl",
          pdf_file_path as "pdfFilePath",
          'Database_Prospek' as "sheetSource",
          'mingguan' as type,
          'Prospek Mingguan' as "subType"
        FROM database_prospek
        WHERE tgl_id IS NOT NULL
        ORDER BY tgl_id DESC
      `),
      pool.query(`
        SELECT
          to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
          to_char(tgl_id, 'YYYY-MM-DD') as "sortTime",
          forecaster,
          status_qc as "statusQC",
          status_sosmed as "statusSosmed",
          previews_json as "previewsJson",
          resume_url as "resumeUrl",
          pdf_file_path as "pdfFilePath",
          'Database_Bandara' as "sheetSource",
          'bandara' as type,
          'Bandara (H+1)' as "subType"
        FROM database_bandara
        WHERE tgl_id IS NOT NULL
        ORDER BY tgl_id DESC
      `),
      pool.query(`
        SELECT
          id as "recordId",
          to_char(tgl_utc, 'YYYY-MM-DD') as "tglId",
          created_at as "sortTime",
          forecaster,
          verifikator,
          warning_type as "warningType",
          action_type as "actionType",
          seq_no as "seqNo",
          status as "lifecycleStatus",
          icao_message as summary,
          pdf_file_path as "pdfFilePath",
          'database_aerodrome_warnings' as "sheetSource",
          'aerodrome' as type
        FROM database_aerodrome_warnings
        ORDER BY created_at DESC, id DESC
        LIMIT 200
      `),
      pool.query(`
        SELECT
          id as "recordId",
          doc_key as "docKey",
          to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
          updated_at as "sortTime",
          forecaster,
          shift_leader as verifikator,
          jam_utc as "jamUtc",
          flight_number as "flightNumber",
          route_from as "routeFrom",
          pdf_file_path as "pdfFilePath",
          'database_flight_doc' as "sheetSource",
          'flight' as type
        FROM database_flight_doc
        ORDER BY tgl_id DESC, jam_utc DESC
        LIMIT 200
      `),
      pool.query(`
        SELECT
          id as "recordId",
          product_mode as "productMode",
          wilayah,
          to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
          created_at as "sortTime",
          jam_buat as "jamBuat",
          jam_berlaku as "jamBerlaku",
          jam_berakhir as "jamBerakhir",
          zona_waktu as "zonaWaktu",
          fenomena,
          forecaster,
          verifikator,
          status_qc as "statusQC",
          status_sosmed as "statusSosmed",
          'database_nowcasting' as "sheetSource",
          'nowcasting' as type
        FROM database_nowcasting
        ORDER BY created_at DESC, id DESC
        LIMIT 200
      `),
      pool.query(`
        SELECT form_id, COUNT(*)::int AS active_count
        FROM infographic_templates
        WHERE is_active = TRUE
        GROUP BY form_id
      `),
    ]);

    const infoCountMap = new Map(infoRes.rows.map((r) => [r.form_id, r.active_count]));

    const normalizeHmb = (r) => ({
      id: `${r.type}_${r.tglId}`,
      recordId: r.tglId,
      type: r.type,
      subType: r.subType,
      tglId: r.tglId,
      sortTime: r.sortTime,
      forecaster: r.forecaster || '-',
      verifikator: '',
      summary: r.type === 'harian' ? 'Peringatan Dini 3 Hari' : r.type === 'mingguan' ? 'Prospek Cuaca 7 Hari' : 'Prakiraan Cuaca Bandara El Tari',
      statusQC: r.statusQC || 'NEED QC',
      // 'Sending' tanpa proses kirim yang aktif (mis. server restart) → tampil sebagai Belum Dikonfirmasi.
      statusSosmed: r.statusSosmed === 'Sending' && !dispatchTracker.isActive(r.type, r.tglId)
        ? 'Belum Dikonfirmasi'
        : (r.statusSosmed || 'Belum Terkirim'),
      lifecycleStatus: r.statusQC || 'NEED QC',
      previewsJson: r.previewsJson,
      resumeUrl: r.resumeUrl,
      pdfUrl: r.pdfFilePath || null,
      hasInfographic: (infoCountMap.get(r.type) || 0) > 0,
      sheetSource: r.sheetSource,
    });

    const aeroNormalized = aeroRes.rows.map((r) => ({
      id: `aerodrome_${r.recordId}`,
      recordId: r.recordId,
      type: 'aerodrome',
      subType: `${r.warningType === 'WS_WRNG' ? 'WS WRNG' : 'AD WRNG'} #${r.seqNo}${r.actionType === 'CANCEL' ? ' (CNL)' : ''}`,
      tglId: r.tglId,
      sortTime: r.sortTime,
      forecaster: r.forecaster || '-',
      verifikator: r.verifikator || '',
      summary: r.summary || '',
      statusQC: 'QC PASS',
      statusSosmed: '-',
      lifecycleStatus: r.lifecycleStatus || 'ACTIVE',
      pdfUrl: r.pdfFilePath ? `/api/aerodrome/${r.recordId}/pdf` : null,
      hasInfographic: (infoCountMap.get('aerodrome') || 0) > 0,
      sheetSource: r.sheetSource,
    }));

    const flightNormalized = flightRes.rows.map((r) => ({
      id: `flight_${r.recordId}`,
      recordId: r.recordId,
      docKey: r.docKey,
      jamUtc: r.jamUtc,
      type: 'flight',
      subType: `Flight ${r.jamUtc} UTC`,
      tglId: r.tglId,
      sortTime: r.sortTime,
      forecaster: r.forecaster || '-',
      verifikator: r.verifikator || '',
      summary: [r.routeFrom, r.flightNumber].filter(Boolean).join(' • '),
      statusQC: 'QC PASS',
      statusSosmed: '-',
      lifecycleStatus: r.pdfFilePath ? 'PDF SIAP' : 'TERSIMPAN',
      // Lewat API (bukan file /uploads langsung): PDF diambil dari pdf_base64 di DB atau dibuat ulang bila file hilang.
      pdfUrl: r.pdfFilePath ? `/api/flight-doc/${encodeURIComponent(r.docKey)}/pdf` : null,
      hasInfographic: (infoCountMap.get('flight') || 0) > 0,
      sheetSource: r.sheetSource,
    }));

    const nowcastNormalized = nowcastRes.rows.map((r) => ({
      id: `nowcasting_${r.recordId}`,
      recordId: r.recordId,
      type: 'nowcasting',
      subType: `Nowcasting${r.productMode === 'UPDATE' ? ' (UPD)' : ''}`,
      tglId: r.tglId,
      sortTime: r.sortTime,
      forecaster: r.forecaster || '-',
      verifikator: r.verifikator || '',
      summary: `${r.fenomena} (${r.jamBerlaku}-${r.jamBerakhir} ${r.zonaWaktu}) • ${r.wilayah}`,
      statusQC: r.statusQC || 'NEED QC',
      statusSosmed: r.statusSosmed || 'Belum Terkirim',
      lifecycleStatus: r.statusQC || 'TERSIMPAN',
      pdfUrl: null,
      hasInfographic: true,
      sheetSource: r.sheetSource,
    }));

    const combinedData = [
      ...harianRes.rows.map(normalizeHmb),
      ...prospekRes.rows.map(normalizeHmb),
      ...bandaraRes.rows.map(normalizeHmb),
      ...aeroNormalized,
      ...flightNormalized,
      ...nowcastNormalized,
    ].sort((a, b) => new Date(b.sortTime || b.tglId) - new Date(a.sortTime || a.tglId));

    res.json(combinedData);
  } catch (err) {
    console.error('Error fetching dashboard:', err);
    res.status(500).json({ error: err.message });
  }
});

// ── Prioritas & Status Produk (butuh login, hanya baca) ───────────────────────
// GET /api/dashboard/production-status — kartu status per produk yang tampil (visibleIds Admin → Produk Dashboard),
// diurutkan menurut severity. Lihat services/productionStatusService.js.
router.get('/production-status', requireAuth, async (req, res) => {
  try {
    // ?view=observer: pekerjaan observasi (services/observerStatusService.js), tidak mengikuti visibleIds.
    if (req.query.view === 'observer') return res.json({ status: 'success', ...(await getObserverStatus(req.user)) });
    const { visibleIds } = getProductsConfig();
    res.json({ status: 'success', ...(await getProductionStatus({ visibleIds })) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat status produk');
  }
});

// ── Dashboard Observer (butuh login, hanya baca) ──────────────────────────────
// GET /api/dashboard/observer/summary — kondisi terkini WATT dan rekap dinas akun yang login.
router.get('/observer/summary', requireAuth, async (req, res) => {
  try {
    res.json({ status: 'success', ...(await getObserverSummary(req.user)) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat kondisi terkini');
  }
});

// GET /api/dashboard/observer/log?date=YYYY-MM-DD (UTC, bawaan hari ini)
router.get('/observer/log', requireAuth, async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const date = req.query.date || today;
    requireDate(date, 'Tanggal');
    if (Number.isNaN(Date.parse(date))) return res.status(400).json({ error: 'Tanggal tidak valid.' });
    if (date > today) return res.status(400).json({ error: 'Tanggal belum terjadi (UTC).' });
    res.json({ status: 'success', ...(await getObserverLog(req.user, date)) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat log laporan');
  }
});

// ── Arsip Seluruh Produk (butuh login) ────────────────────────────────────────
// GET /api/dashboard/archive — daftar terpaginasi + filter/sort di server, jumlah per kategori, daftar user.
router.get('/archive', requireAuth, async (req, res) => {
  try {
    res.json({ status: 'success', ...(await archiveService.listArchive(req.query)) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat arsip');
  }
});

// GET /api/dashboard/archive/export.csv — filter sama dengan daftar (maks. 5.000 baris).
router.get('/archive/export.csv', requireAuth, async (req, res) => {
  try {
    const result = await archiveService.listArchive(req.query, { limitOverride: 5000 });
    await auditLog(req, 'archive.export', { total: result.items.length, filters: req.query });
    const stamp = new Date().toISOString().slice(0, 10);
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="Arsip_Produk_${stamp}.csv"`,
      'Cache-Control': 'no-store',
    });
    res.send(archiveService.toCsv(result.items));
  } catch (err) {
    handleRouteError(res, err, 'Gagal mengekspor arsip');
  }
});

// GET /api/dashboard/archive/:type/:key/history — riwayat aktivitas + daftar versi.
router.get('/archive/:type/:key/history', requireAuth, async (req, res) => {
  try {
    res.json({ status: 'success', ...(await archiveService.getHistory(req.params.type, req.params.key)) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat riwayat');
  }
});

// GET /api/dashboard/archive/:type/:key/versions/:versionNo — isi snapshot satu versi (read-only).
router.get('/archive/:type/:key/versions/:versionNo', requireAuth, async (req, res) => {
  try {
    const version = await archiveService.getVersion(req.params.type, req.params.key, Number(req.params.versionNo));
    res.json({ status: 'success', version });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat versi');
  }
});

// POST /api/dashboard/archive/:type/:key/activity — catat unduhan yang tidak lewat endpoint ber-login
// (mis. PDF Aerodrome/Flight Doc via tautan GET). Hanya 'download'; identitas dari req.user.
const CLIENT_DOWNLOAD_FORMATS = ['pdf', 'png', 'zip', 'docx'];
router.post('/archive/:type/:key/activity', requireAuth, async (req, res) => {
  try {
    const { type, key } = req.params;
    const format = String(req.body?.format || '').toLowerCase();
    if (req.body?.activity !== 'download' || !CLIENT_DOWNLOAD_FORMATS.includes(format)) {
      return res.status(400).json({ status: 'error', error: 'Aktivitas tidak dikenal' });
    }
    if (!(await archiveService.recordExists(type, key))) {
      return res.status(404).json({ status: 'error', error: 'Data arsip tidak ditemukan' });
    }
    await recordActivity(req, { type, key, activity: 'download', description: `${format.toUpperCase()} diunduh`, details: { format } });
    res.json({ status: 'success' });
  } catch (err) {
    handleRouteError(res, err, 'Gagal mencatat aktivitas');
  }
});

// Kunci riwayat untuk ekspor infografis: tglId (Harian/Mingguan/Bandara) atau recordId.
function infographicActivityKey(body, tglId) {
  const type = body?.type;
  if (type === 'harian' || type === 'mingguan' || type === 'bandara') return tglId || body?.tglId;
  return body?.recordId;
}

// GET /api/dashboard/infographic-groups?type= — grup infografis aktif untuk pemilih grup (migration 035).
// Respons { ready, groups[{ id, name, kind, isDefault, baseName, activeCount }], defaultId }.
router.get('/infographic-groups', requireAuth, async (req, res) => {
  try {
    const type = String(req.query.type || '');
    getTableForType(type);
    res.json({ status: 'success', ...(await listActiveGroups(type)) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat grup infografis');
  }
});

// POST /api/dashboard/render-infographic - Render active EJS infographic slides for any archive row
router.post('/render-infographic', requireAuth, async (req, res) => {
  try {
    const result = await renderArchiveSlides(req.body, { baseUrl: `${req.protocol}://${req.get('host')}` });
    res.json({ status: 'success', ...result });
  } catch (err) {
    if (err.status && err.status < 500) return res.status(err.status).json({ status: 'error', error: err.message });
    console.error('Error rendering archive infographic:', err);
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// POST /api/dashboard/infographic-png - Ekspor satu slide ke PNG 1080×1350 dengan Chromium (Puppeteer).
// Slide dirender ulang di server dari data DB (bukan HTML kiriman client), sehingga hasil = preview.
router.post('/infographic-png', requireAuth, async (req, res) => {
  try {
    const slideId = Number(req.body?.slideId);
    if (!Number.isInteger(slideId) || slideId < 1) throw httpError(400, 'slideId wajib diisi.');
    const result = await renderArchiveSlides(req.body, { baseUrl: `${req.protocol}://${req.get('host')}` });
    const idx = result.slides.findIndex((s) => s.id === slideId);
    if (idx < 0) throw httpError(404, 'Slide tidak ditemukan atau kosong untuk data ini.');

    const [out] = await renderSlidesToPng([result.slides[idx]]);
    auditLog(req, 'infographic.png_export', { type: req.body?.type, tglId: result.tglId, slideId, groupId: result.group?.id || null });
    recordActivity(req, {
      type: req.body?.type, key: infographicActivityKey(req.body, result.tglId), activity: 'download',
      description: `PNG infografis diunduh (${out.slideName})`, details: { format: 'png', slideId },
    });
    const fileName = slideFileName(idx, `${out.slideName}_${result.tglId || ''}`);
    res.set({ 'Content-Type': 'image/png', 'Content-Disposition': `attachment; filename="${fileName}"`, 'Cache-Control': 'no-store' });
    res.send(out.png);
  } catch (err) {
    if (err.status && err.status < 500) return res.status(err.status).json({ status: 'error', error: err.message });
    handleRouteError(res, err, 'Gagal mengekspor PNG infografis');
  }
});

// POST /api/dashboard/infographic-zip - Unduh semua slide aktif (yang tidak kosong) sebagai ZIP berisi PNG.
router.post('/infographic-zip', requireAuth, async (req, res) => {
  try {
    const result = await renderArchiveSlides(req.body, { baseUrl: `${req.protocol}://${req.get('host')}` });
    if (!result.slides.length) throw httpError(404, 'Tidak ada slide untuk diunduh.');
    const pngs = await renderSlidesToPng(result.slides);
    const zip = new PizZip();
    pngs.forEach((p, i) => zip.file(slideFileName(i, p.slideName), p.png));
    const buffer = zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
    auditLog(req, 'infographic.zip_export', { type: req.body?.type, tglId: result.tglId, slides: pngs.length, groupId: result.group?.id || null });
    recordActivity(req, {
      type: req.body?.type, key: infographicActivityKey(req.body, result.tglId), activity: 'download',
      description: `ZIP infografis diunduh (${pngs.length} slide)`, details: { format: 'zip', slides: pngs.length },
    });
    const type = String(req.body?.type || 'infografis').replace(/[^A-Za-z0-9_-]+/g, '');
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="Infografis_${type}_${result.tglId || ''}.zip"`,
      'Cache-Control': 'no-store',
    });
    res.send(buffer);
  } catch (err) {
    if (err.status && err.status < 500) return res.status(err.status).json({ status: 'error', error: err.message });
    handleRouteError(res, err, 'Gagal mengunduh semua infografis');
  }
});

/** Aturan fenomena dari query { type, phenomenonId }; melempar 400 bila tidak dikenal. */
function ruleFromQuery({ type, phenomenonId }) {
  const rule = getPhenomenonRules(type).find((r) => r.id === phenomenonId);
  if (!rule) throw httpError(400, 'Fenomena tidak dikenal');
  return rule;
}

function sendSourceError(res, err, message) {
  const status = err.status || err.statusCode;
  if (status) return res.status(status).json({ status: 'error', error: err.message });
  return handleRouteError(res, err, message);
}

// GET /api/dashboard/infographic-image/sources?type=&phenomenonId= - Gambar yang bisa diambil dari sumber resmi
router.get('/infographic-image/sources', requireAuth, async (req, res) => {
  try {
    res.json({ status: 'success', ...(await daftarSumber(ruleFromQuery(req.query))) });
  } catch (err) {
    sendSourceError(res, err, 'Gagal memuat sumber gambar');
  }
});

// GET /api/dashboard/infographic-image/source?type=&phenomenonId=&id= - Isi satu gambar sumber (tidak disimpan)
router.get('/infographic-image/source', requireAuth, async (req, res) => {
  try {
    const { buffer, contentType } = await ambilGambarSumber(ruleFromQuery(req.query), String(req.query.id || ''));
    res.set({ 'Content-Type': contentType, 'Cache-Control': 'private, max-age=300' });
    res.send(buffer);
  } catch (err) {
    sendSourceError(res, err, 'Gagal mengambil gambar');
  }
});

// DELETE /api/dashboard/infographic-image?type=&tglId=&phenomenonId= - Hapus gambar fenomena yang diunggah
router.delete('/infographic-image', requireAuth, async (req, res) => {
  try {
    const { type, tglId } = req.query;
    const rule = ruleFromQuery(req.query);
    requireDate(tglId);
    if (!findUploadedImage(type, tglId, rule.id)) throw httpError(404, 'Gambar sudah tidak ada');
    removeUploadedImages(type, tglId, rule.id);
    await auditLog(req, 'infographic.image_delete', { type, tglId, phenomenonId: rule.id });
    res.json({ status: 'success' });
  } catch (err) {
    sendSourceError(res, err, 'Gagal menghapus gambar fenomena');
  }
});

// POST /api/dashboard/infographic-image - Upload manual gambar fenomena (multipart: type, tglId, phenomenonId, image)
// Dipakai bila gambar fenomena dari konfigurasi kosong/gagal diambil, sebelum infografis dibuat.
router.post('/infographic-image', requireAuth, (req, res, next) => {
  uploadPhenomenonImage.single('image')(req, res, (err) => {
    if (err) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 400 : (err.statusCode || 400);
      const message = err.code === 'LIMIT_FILE_SIZE' ? 'Ukuran gambar maksimal 2 MB' : err.message;
      return res.status(status).json({ status: 'error', error: message });
    }
    return next();
  });
}, async (req, res) => {
  try {
    const { type, tglId, phenomenonId } = req.body || {};
    const rules = getPhenomenonRules(type);
    if (!rules.length) {
      return res.status(400).json({ status: 'error', error: 'Produk ini tidak memakai gambar fenomena' });
    }
    requireDate(tglId);
    const rule = rules.find((r) => r.id === phenomenonId);
    if (!rule) {
      return res.status(400).json({ status: 'error', error: 'Fenomena tidak dikenal' });
    }
    if (!req.file) {
      return res.status(400).json({ status: 'error', error: 'File gambar wajib diunggah' });
    }

    const ext = PHENOMENON_IMAGE_MIME[(req.file.mimetype || '').toLowerCase()];
    const dir = getUploadDir(type, tglId);
    fs.mkdirSync(dir, { recursive: true });
    removeUploadedImages(type, tglId, rule.id);
    fs.writeFileSync(path.join(dir, `${rule.id}${ext}`), req.file.buffer);

    await auditLog(req, 'infographic.image_upload', {
      type,
      tglId,
      phenomenonId: rule.id,
      size: req.file.size,
      mimetype: req.file.mimetype,
    });

    res.json({ status: 'success', phenomenonId: rule.id, label: rule.label });
  } catch (err) {
    handleRouteError(res, err, 'Gagal mengunggah gambar fenomena');
  }
});

// DELETE /api/dashboard/:type/:idOrTgl
router.delete('/:type/:tglId', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const { type, tglId } = req.params;
    const table = getTableForType(type);

    // Produk yang boleh punya banyak record per tanggal dihapus per id, bukan per tanggal.
    if (['aerodrome', 'flight', 'lewotobi', 'nowcasting', 'siaran-pers'].includes(type) && !/^\d+$/.test(tglId)) {
      return res.status(400).json({ error: 'ID record tidak valid' });
    }

    if (type === 'siaran-pers') {
      await require('./siaranPers').hapusRecord(tglId); // termasuk gambar unggahannya
    } else if (type === 'nowcasting') {
      await pool.query(`DELETE FROM ${table} WHERE id = $1`, [tglId]);
    } else if (type === 'aerodrome' || type === 'flight' || type === 'lewotobi') {
      const { rows } = await pool.query(`SELECT pdf_file_path FROM ${table} WHERE id = $1`, [tglId]);
      if (rows[0]?.pdf_file_path) {
        const cleanRel = rows[0].pdf_file_path.replace(/^\/+/, '');
        const fullPath = path.join(__dirname, '..', cleanRel);
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      }
      await pool.query(`DELETE FROM ${table} WHERE id = $1`, [tglId]);
    } else {
      try {
        let pdfFileName = `PERINGATAN_DINI_${tglId}.pdf`;
        if (type === 'mingguan') pdfFileName = `PROSPEK_MINGGUAN_${tglId}.pdf`;
        else if (type === 'bandara') pdfFileName = `BANDARA_${tglId}.pdf`;
        const pdfPath = path.join(__dirname, '..', 'uploads', 'pdfs', pdfFileName);
        if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);

        const pngPrefix = `img_${tglId}_${type}`;
        const pngDir = path.join(__dirname, '..', 'uploads', 'pngs');
        if (fs.existsSync(pngDir)) {
          fs.readdirSync(pngDir).forEach((file) => {
            if (file.startsWith(pngPrefix)) fs.unlinkSync(path.join(pngDir, file));
          });
        }
      } catch (fileErr) {
        console.error('Error deleting associated files:', fileErr);
      }
      await pool.query(`DELETE FROM ${table} WHERE tgl_id = $1`, [tglId]);
    }

    await auditLog(req, 'history.delete', { type, tglId });
    await recordActivity(req, { type, key: tglId, activity: 'delete', description: 'Record dihapus dari riwayat produk' });
    res.json({ message: `History ${type} (${tglId}) berhasil dihapus.` });
  } catch (err) {
    console.error('Error deleting history:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
