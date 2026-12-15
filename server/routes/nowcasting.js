const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { recordActivity } = require('../utils/productActivity');
const { handleRouteError, requireDate } = require('../utils/security');
const {
  parseUploadedMapFile,
  getStoredMapData,
  saveMapMeta,
  generateNowcastingTexts,
} = require('../utils/nowcastingHelper');

const tmpUploadDir = path.join(__dirname, '../uploads/tmp');
if (!fs.existsSync(tmpUploadDir)) fs.mkdirSync(tmpUploadDir, { recursive: true });

const uploadMap = multer({
  dest: tmpUploadDir,
  limits: { fileSize: 30 * 1024 * 1024 },
});

// GET /api/nowcasting/map-data - Fetch stored GeoJSON, metadata, and kab/kec hierarchy
router.get('/map-data', async (req, res) => {
  try {
    const data = getStoredMapData();
    res.json({ status: 'success', ...data });
  } catch (err) {
    console.error('Error reading nowcasting map:', err);
    handleRouteError(res, err);
  }
});

// POST /api/nowcasting/upload-map - Upload .zip (SHP+DBF), .shp, or .geojson
router.post('/upload-map', requireAuth, requireRole(['admin', 'superadmin', 'forecaster']), uploadMap.single('mapFile'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'File peta (.zip SHP atau .geojson) wajib diunggah.' });
    }
    const result = await parseUploadedMapFile(req.file);
    try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    await auditLog(req, 'nowcasting.map_upload', {
      fileName: result.meta.fileName,
      featureCount: result.meta.featureCount,
    });
    res.json({ status: 'success', ...result });
  } catch (err) {
    if (req.file?.path) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    }
    console.error('Error uploading nowcasting map:', err);
    res.status(400).json({ error: err.message || 'Gagal memproses file peta.' });
  }
});

// PUT /api/nowcasting/map-config - Update attribute mapping (kabKey, kecKey) & inset layout
router.put('/map-config', requireAuth, requireRole(['admin', 'superadmin', 'forecaster']), async (req, res) => {
  try {
    const { kabKey, kecKey, layoutMode, insets } = req.body || {};
    const updates = {};
    if (typeof kabKey === 'string') updates.kabKey = kabKey;
    if (typeof kecKey === 'string') updates.kecKey = kecKey;
    if (layoutMode === 'ntt_inset' || layoutMode === 'full') updates.layoutMode = layoutMode;
    if (Array.isArray(insets)) updates.insets = insets;

    const meta = saveMapMeta(updates);
    const full = getStoredMapData();
    await auditLog(req, 'nowcasting.map_config', { kabKey: meta.kabKey, kecKey: meta.kecKey, layoutMode: meta.layoutMode });
    res.json({ status: 'success', meta: full.meta, hierarchy: full.hierarchy });
  } catch (err) {
    console.error('Error updating map config:', err);
    handleRouteError(res, err);
  }
});

// GET /api/nowcasting - List recent nowcasting records
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        id,
        product_mode,
        wilayah,
        to_char(tgl_id, 'YYYY-MM-DD') as tgl_id,
        jam_buat,
        zona_waktu,
        fenomena,
        jam_berlaku,
        jam_berakhir,
        peringatan_json,
        meluas_json,
        unit_organisasi,
        laman_resmi,
        narrative_wa,
        narrative_plain,
        forecaster,
        nip,
        verifikator,
        status_qc,
        status_sosmed,
        created_at,
        updated_at
      FROM database_nowcasting
      ORDER BY tgl_id DESC, created_at DESC, id DESC
      LIMIT 100
    `);
    res.json({ status: 'success', data: rows });
  } catch (err) {
    console.error('Error fetching nowcasting list:', err);
    handleRouteError(res, err);
  }
});

// GET /api/nowcasting/:id - Get single record
router.get('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID tidak valid' });
    const { rows } = await pool.query(
      `SELECT *, to_char(tgl_id, 'YYYY-MM-DD') as tgl_id FROM database_nowcasting WHERE id = $1`,
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Data nowcasting tidak ditemukan' });
    res.json({ status: 'success', data: rows[0] });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/nowcasting - Create new nowcasting record
router.post('/', requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    requireDate(body.tgl_id);
    const product_mode = body.product_mode === 'UPDATE' ? 'UPDATE' : 'BARU';
    const wilayah = String(body.wilayah || 'Nusa Tenggara Timur').trim();
    const jam_buat = String(body.jam_buat || '00:00').trim();
    const zona_waktu = ['WIB', 'WITA', 'WIT'].includes(body.zona_waktu) ? body.zona_waktu : 'WITA';
    const fenomena = String(body.fenomena || 'Hujan Lebat').trim();
    const jam_berlaku = String(body.jam_berlaku || '00:10').trim();
    const jam_berakhir = String(body.jam_berakhir || '03:00').trim();
    const peringatan_json = Array.isArray(body.peringatan_json) ? body.peringatan_json : [];
    const meluas_json = Array.isArray(body.meluas_json) ? body.meluas_json : [];
    const unit_organisasi = String(body.unit_organisasi || `Prakirawan BMKG ${wilayah}`).trim();
    const laman_resmi = String(body.laman_resmi || 'https://nowcasting.bmkg.go.id').trim();
    const forecaster = String(body.forecaster || req.user?.nama || '').trim();
    const nip = String(body.nip || req.user?.nip || '').trim();
    const verifikator = String(body.verifikator || '').trim();

    const texts = generateNowcastingTexts({
      product_mode,
      wilayah,
      tgl_id: body.tgl_id,
      jam_buat,
      zona_waktu,
      fenomena,
      jam_berlaku,
      jam_berakhir,
      peringatan_json,
      meluas_json,
      unit_organisasi,
      laman_resmi,
    });

    const narrative_wa = body.narrative_wa || texts.narrative_wa;
    const narrative_plain = body.narrative_plain || texts.narrative_plain;

    const { rows } = await pool.query(
      `INSERT INTO database_nowcasting (
        product_mode, wilayah, tgl_id, jam_buat, zona_waktu, fenomena,
        jam_berlaku, jam_berakhir, peringatan_json, meluas_json,
        unit_organisasi, laman_resmi, narrative_wa, narrative_plain,
        forecaster, nip, verifikator
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
      RETURNING *, to_char(tgl_id, 'YYYY-MM-DD') as tgl_id`,
      [
        product_mode,
        wilayah,
        body.tgl_id,
        jam_buat,
        zona_waktu,
        fenomena,
        jam_berlaku,
        jam_berakhir,
        JSON.stringify(peringatan_json),
        JSON.stringify(meluas_json),
        unit_organisasi,
        laman_resmi,
        narrative_wa,
        narrative_plain,
        forecaster,
        nip,
        verifikator,
      ]
    );

    await auditLog(req, 'nowcasting.create', { id: rows[0].id, tgl_id: body.tgl_id, product_mode, fenomena });
    await recordActivity(req, { type: 'nowcasting', row: rows[0], activity: 'create', description: 'Dokumen dibuat' });
    res.json({ status: 'success', data: rows[0] });
  } catch (err) {
    console.error('Error saving nowcasting:', err);
    handleRouteError(res, err);
  }
});

// PUT /api/nowcasting/:id - Update existing nowcasting record
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID tidak valid' });
    const body = req.body || {};
    requireDate(body.tgl_id);

    const product_mode = body.product_mode === 'UPDATE' ? 'UPDATE' : 'BARU';
    const wilayah = String(body.wilayah || 'Nusa Tenggara Timur').trim();
    const jam_buat = String(body.jam_buat || '00:00').trim();
    const zona_waktu = ['WIB', 'WITA', 'WIT'].includes(body.zona_waktu) ? body.zona_waktu : 'WITA';
    const fenomena = String(body.fenomena || 'Hujan Lebat').trim();
    const jam_berlaku = String(body.jam_berlaku || '00:10').trim();
    const jam_berakhir = String(body.jam_berakhir || '03:00').trim();
    const peringatan_json = Array.isArray(body.peringatan_json) ? body.peringatan_json : [];
    const meluas_json = Array.isArray(body.meluas_json) ? body.meluas_json : [];
    const unit_organisasi = String(body.unit_organisasi || `Prakirawan BMKG ${wilayah}`).trim();
    const laman_resmi = String(body.laman_resmi || 'https://nowcasting.bmkg.go.id').trim();
    const forecaster = String(body.forecaster || req.user?.nama || '').trim();
    const nip = String(body.nip || req.user?.nip || '').trim();
    const verifikator = String(body.verifikator || '').trim();

    const texts = generateNowcastingTexts({
      product_mode,
      wilayah,
      tgl_id: body.tgl_id,
      jam_buat,
      zona_waktu,
      fenomena,
      jam_berlaku,
      jam_berakhir,
      peringatan_json,
      meluas_json,
      unit_organisasi,
      laman_resmi,
    });

    const narrative_wa = body.narrative_wa || texts.narrative_wa;
    const narrative_plain = body.narrative_plain || texts.narrative_plain;

    const { rows } = await pool.query(
      `UPDATE database_nowcasting SET
        product_mode = $1, wilayah = $2, tgl_id = $3, jam_buat = $4, zona_waktu = $5,
        fenomena = $6, jam_berlaku = $7, jam_berakhir = $8, peringatan_json = $9,
        meluas_json = $10, unit_organisasi = $11, laman_resmi = $12,
        narrative_wa = $13, narrative_plain = $14, forecaster = $15, nip = $16,
        verifikator = $17, updated_at = NOW()
      WHERE id = $18
      RETURNING *, to_char(tgl_id, 'YYYY-MM-DD') as tgl_id`,
      [
        product_mode,
        wilayah,
        body.tgl_id,
        jam_buat,
        zona_waktu,
        fenomena,
        jam_berlaku,
        jam_berakhir,
        JSON.stringify(peringatan_json),
        JSON.stringify(meluas_json),
        unit_organisasi,
        laman_resmi,
        narrative_wa,
        narrative_plain,
        forecaster,
        nip,
        verifikator,
        id,
      ]
    );

    if (rows.length === 0) return res.status(404).json({ error: 'Data nowcasting tidak ditemukan' });
    await auditLog(req, 'nowcasting.update', { id, tgl_id: body.tgl_id, product_mode, fenomena });
    await recordActivity(req, { type: 'nowcasting', row: rows[0], activity: 'update', description: 'Isi dokumen diperbarui' });
    res.json({ status: 'success', data: rows[0] });
  } catch (err) {
    console.error('Error updating nowcasting:', err);
    handleRouteError(res, err);
  }
});

// DELETE /api/nowcasting/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'ID tidak valid' });
    const { rowCount } = await pool.query('DELETE FROM database_nowcasting WHERE id = $1', [id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Data nowcasting tidak ditemukan' });
    await auditLog(req, 'nowcasting.delete', { id });
    res.json({ status: 'success' });
  } catch (err) {
    handleRouteError(res, err);
  }
});

module.exports = router;
