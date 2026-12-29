const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { recordActivity } = require('../utils/productActivity');
const { recentHandler } = require('../utils/recentInputs');
const { sanitizeFields, flattenFields, requireDate, normalizeStatus, STATUS_QC, STATUS_SOSMED, handleRouteError } = require('../utils/security');

// POST /api/daily/save - replaces GAS saveData(p)
router.post('/save', requireAuth, async (req, res) => {
  try {
    const p = flattenFields(sanitizeFields(req.body, ['Dinamika_Atmosfer', 'Himbauan']), ['Dinamika_Atmosfer', 'Himbauan']);
    requireDate(p.ID_Tanggal, 'ID_Tanggal');
    const query = `
      INSERT INTO database_harian (
        tgl_id, forecaster, dinamika_atmosfer, himbauan,
        day1_waspada, day1_siaga, day1_awas, day1_angin,
        day2_waspada, day2_siaga, day2_awas, day2_angin,
        day3_waspada, day3_siaga, day3_awas, day3_angin,
        updated_at, status_qc, status_sosmed, raw_checkboxes, nip
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, $8,
        $9, $10, $11, $12,
        $13, $14, $15, $16,
        NOW(), $17, $18, $19, $20
      )
      ON CONFLICT (tgl_id) DO UPDATE SET
        forecaster = EXCLUDED.forecaster,
        dinamika_atmosfer = EXCLUDED.dinamika_atmosfer,
        himbauan = EXCLUDED.himbauan,
        day1_waspada = EXCLUDED.day1_waspada,
        day1_siaga = EXCLUDED.day1_siaga,
        day1_awas = EXCLUDED.day1_awas,
        day1_angin = EXCLUDED.day1_angin,
        day2_waspada = EXCLUDED.day2_waspada,
        day2_siaga = EXCLUDED.day2_siaga,
        day2_awas = EXCLUDED.day2_awas,
        day2_angin = EXCLUDED.day2_angin,
        day3_waspada = EXCLUDED.day3_waspada,
        day3_siaga = EXCLUDED.day3_siaga,
        day3_awas = EXCLUDED.day3_awas,
        day3_angin = EXCLUDED.day3_angin,
        updated_at = NOW(),
        status_qc = EXCLUDED.status_qc,
        status_sosmed = EXCLUDED.status_sosmed,
        raw_checkboxes = EXCLUDED.raw_checkboxes,
        nip = EXCLUDED.nip
      RETURNING *, (xmax = 0) AS inserted
    `;

    const values = [
      p.ID_Tanggal, p.Forecaster, p.Dinamika_Atmosfer, p.Himbauan,
      p.Day1_Waspada, p.Day1_Siaga, p.Day1_Awas, p.Day1_Angin,
      p.Day2_Waspada, p.Day2_Siaga, p.Day2_Awas, p.Day2_Angin,
      p.Day3_Waspada, p.Day3_Siaga, p.Day3_Awas, p.Day3_Angin,
      normalizeStatus(p.StatusQC, STATUS_QC, 'NEED QC', 'StatusQC'),
      normalizeStatus(p.StatusKirimSosmed, STATUS_SOSMED, 'Belum Terkirim', 'StatusKirimSosmed'),
      JSON.stringify(p.RawCheckboxes || {}),
      p.NIP || ''
    ];

    const result = await pool.query(query, values);
    const isUpdate = result.rows[0] ? true : false;
    await auditLog(req, 'daily.save', { tglId: p.ID_Tanggal });
    const savedRow = result.rows[0];
    await recordActivity(req, {
      type: 'harian',
      row: savedRow,
      activity: savedRow?.inserted ? 'create' : 'update',
      description: savedRow?.inserted ? 'Dokumen dibuat' : 'Isi dokumen diperbarui',
      details: { statusQC: savedRow?.status_qc, forecaster: savedRow?.forecaster },
    });
    res.json({
      status: 'success',
      message: isUpdate ? 'Data Revisi Berhasil Disimpan!' : 'Data Baru Berhasil Ditambahkan!'
    });
  } catch (err) {
    console.error('Error saving daily data:', err);
    handleRouteError(res, err);
  }
});

// GET /api/daily/recent?exclude=YYYY-MM-DD — poin Dinamika & Himbauan dari 1–3 input
// terakhir untuk modal Cari Template (jumlah: productSettings.harian.recentInputCount).
router.get('/recent', requireAuth, recentHandler({
  productId: 'harian',
  table: 'database_harian',
  columns: 'dinamika_atmosfer, himbauan',
  extract: (r) => ({ dinamika: r.dinamika_atmosfer, himbauan: r.himbauan }),
}));

// GET /api/daily/recall?tglId=YYYY-MM-DD - replaces GAS recallData(tglId, 'Database')
router.get('/recall', async (req, res) => {
  try {
    const { tglId } = req.query;
    if (!tglId) return res.status(400).json({ exists: false, error: 'tglId required' });

    const { rows } = await pool.query(
      `SELECT
        to_char(tgl_id, 'YYYY-MM-DD') as tgl_id,
        forecaster, dinamika_atmosfer, himbauan,
        day1_waspada, day1_siaga, day1_awas, day1_angin,
        day2_waspada, day2_siaga, day2_awas, day2_angin,
        day3_waspada, day3_siaga, day3_awas, day3_angin,
        to_char(updated_at, 'YYYY-MM-DD HH24:MI:SS') as updated_at,
        status_qc, status_sosmed, raw_checkboxes, nip,
        resume_url, previews_json, pdf_file_path
      FROM database_harian WHERE tgl_id = $1`,
      [tglId]
    );

    if (rows.length === 0) {
      return res.json({ exists: false });
    }

    // Convert row to array format (matching GAS behavior)
    const r = rows[0];
    const data = [
      r.tgl_id, r.forecaster, r.dinamika_atmosfer, r.himbauan,
      r.day1_waspada, r.day1_siaga, r.day1_awas, r.day1_angin,
      r.day2_waspada, r.day2_siaga, r.day2_awas, r.day2_angin,
      r.day3_waspada, r.day3_siaga, r.day3_awas, r.day3_angin,
      r.updated_at, r.status_qc, r.status_sosmed,
      r.raw_checkboxes ? JSON.stringify(r.raw_checkboxes) : '{}',
      r.nip, r.resume_url, r.previews_json, r.pdf_file_path
    ];

    res.json({ exists: true, data });
  } catch (err) {
    console.error('Error recalling daily data:', err);
    res.status(500).json({ exists: false, error: err.message });
  }
});

module.exports = router;
