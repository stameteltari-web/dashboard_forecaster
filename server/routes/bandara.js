const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { recordActivity } = require('../utils/productActivity');
const { recentHandler } = require('../utils/recentInputs');
const { sanitizeFields, flattenFields, requireDate, normalizeStatus, STATUS_QC, STATUS_SOSMED, handleRouteError } = require('../utils/security');

// POST /api/bandara/save
router.post('/save', requireAuth, async (req, res) => {
  try {
    const p = flattenFields(sanitizeFields(req.body, ['peringatan']), ['peringatan']);
    requireDate(p.tglId);
    // Map the payload object to database_bandara
    const query = `
      INSERT INTO database_bandara (
        tgl_id, forecaster, peringatan, raw_json, status_qc, status_sosmed, nip
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7
      )
      ON CONFLICT (tgl_id) DO UPDATE SET
        forecaster = EXCLUDED.forecaster,
        peringatan = EXCLUDED.peringatan,
        raw_json = EXCLUDED.raw_json,
        status_qc = EXCLUDED.status_qc,
        status_sosmed = EXCLUDED.status_sosmed,
        nip = EXCLUDED.nip,
        updated_at = NOW()
      RETURNING *, (xmax = 0) AS inserted
    `;

    const values = [
      p.tglId, // Note: frontend sends tglId
      p.forecaster,
      p.peringatan || '',
      JSON.stringify(p.raw_json || {}),
      normalizeStatus(p.statusQC, STATUS_QC, 'NEED QC', 'statusQC'),
      normalizeStatus(p.statusSosmed, STATUS_SOSMED, 'Belum Terkirim', 'statusSosmed'),
      p.nip || ''
    ];

    const result = await pool.query(query, values);
    await auditLog(req, 'bandara.save', { tglId: p.tglId });
    const savedRow = result.rows[0];
    await recordActivity(req, {
      type: 'bandara',
      row: savedRow,
      activity: savedRow?.inserted ? 'create' : 'update',
      description: savedRow?.inserted ? 'Dokumen dibuat (self QC)' : 'Isi dokumen diperbarui (self QC)',
      details: { statusQC: savedRow?.status_qc, forecaster: savedRow?.forecaster },
    });
    res.json({ status: 'success', message: 'Sukses Simpan Data Bandara' });
  } catch (err) {
    console.error('Error saving bandara data:', err);
    handleRouteError(res, err);
  }
});

// GET /api/bandara/latest — data terakhir yang tersimpan (tombol "Muat Data Terakhir").
// Hanya baca; bentuk respons sama dengan /recall.
// POST /api/bandara/preview-infographic — render slide infografis dari isian form yang BELUM disimpan.
// Hanya baca (tidak menulis DB). Baris sementara dibangun dari payload yang sama dengan /save.
router.post('/preview-infographic', requireAuth, async (req, res) => {
  try {
    const p = flattenFields(sanitizeFields(req.body, ['peringatan']), ['peringatan']);
    requireDate(p.tglId);
    const rawJson = p.raw_json && typeof p.raw_json === 'object' ? p.raw_json : {};
    const row = {
      tgl_id: p.tglId,
      forecaster: p.forecaster || '',
      nip: p.nip || '',
      peringatan: p.peringatan || '',
      raw_json: rawJson,
      status_qc: 'NEED QC',
      status_sosmed: 'Belum Terkirim',
    };
    const { renderSlidesForRow } = require('../services/infographicRenderService');
    const result = await renderSlidesForRow('bandara', row, null, {
      baseUrl: `${req.protocol}://${req.get('host')}`,
      groupId: req.body?.groupId,
      theme: req.body?.theme,
    });
    res.json({
      status: 'success', slides: result.slides, tglId: result.tglId, group: result.group,
      theme: result.theme, themeSupported: result.themeSupported,
    });
  } catch (err) {
    if (err.status && !err.statusCode) err.statusCode = err.status;
    handleRouteError(res, err, 'Gagal merender preview infografis');
  }
});

router.get('/latest', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT
        to_char(tgl_id, 'YYYY-MM-DD') as tgl_id,
        forecaster, peringatan, raw_json, status_qc, status_sosmed, nip,
        resume_url, previews_json, pdf_file_path
      FROM database_bandara ORDER BY tgl_id DESC LIMIT 1`
    );

    if (rows.length === 0) return res.json({ exists: false });

    const r = rows[0];
    res.json({
      exists: true,
      data: {
        tglId: r.tgl_id,
        forecaster: r.forecaster,
        peringatan: r.peringatan,
        raw_json: r.raw_json || {},
        statusQC: r.status_qc,
        statusSosmed: r.status_sosmed,
        nip: r.nip,
        resumeUrl: r.resume_url,
        previewsJson: r.previews_json,
        pdfFilePath: r.pdf_file_path
      }
    });
  } catch (err) {
    console.error('Error loading latest bandara data:', err);
    handleRouteError(res, err);
  }
});

// GET /api/bandara/recent?exclude=YYYY-MM-DD — poin Peringatan dari 1–3 input terakhir
// untuk modal Cari Template (jumlah: productSettings.bandara.recentInputCount).
router.get('/recent', requireAuth, recentHandler({
  productId: 'bandara',
  table: 'database_bandara',
  columns: 'peringatan',
  extract: (r) => ({ peringatan: r.peringatan }),
}));

// GET /api/bandara/recall?tglId=YYYY-MM-DD
router.get('/recall', async (req, res) => {
  try {
    const { tglId } = req.query;
    if (!tglId) return res.status(400).json({ exists: false });

    const { rows } = await pool.query(
      `SELECT
        to_char(tgl_id, 'YYYY-MM-DD') as tgl_id,
        forecaster, peringatan, raw_json, status_qc, status_sosmed, nip,
        resume_url, previews_json, pdf_file_path
      FROM database_bandara WHERE tgl_id = $1`,
      [tglId]
    );

    if (rows.length === 0) return res.json({ exists: false });

    const r = rows[0];
    
    // We send back an object matching the payload format for Bandara
    res.json({
      exists: true,
      data: {
        tglId: r.tgl_id,
        forecaster: r.forecaster,
        peringatan: r.peringatan,
        raw_json: r.raw_json || {},
        statusQC: r.status_qc,
        statusSosmed: r.status_sosmed,
        nip: r.nip,
        resumeUrl: r.resume_url,
        previewsJson: r.previews_json,
        pdfFilePath: r.pdf_file_path
      }
    });
  } catch (err) {
    console.error('Error recalling bandara data:', err);
    res.status(500).json({ exists: false, error: err.message });
  }
});

module.exports = router;
