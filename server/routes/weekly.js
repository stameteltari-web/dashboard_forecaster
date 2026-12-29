const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { recordActivity } = require('../utils/productActivity');
const { recentHandler, parseJson } = require('../utils/recentInputs');
const { flattenPantauan } = require('../utils/mingguanFormat');
const { sanitizeFields, flattenFields, requireDate, normalizeStatus, STATUS_QC, STATUS_SOSMED, handleRouteError } = require('../utils/security');

function flattenRawJson(raw) {
  if (!raw || typeof raw !== 'object' || !raw.pantauanData) return raw || {};
  return { ...raw, pantauanData: flattenPantauan(raw.pantauanData) };
}

// POST /api/weekly/save - replaces GAS saveWeeklyFlat(payload)
router.post('/save', requireAuth, async (req, res) => {
  try {
    const p = sanitizeFields(req.body, [
      'Dinamika_Atmosfer', 'Himbauan',
      'P1_PTimor', 'P2_PTimor', 'P1_PRote', 'P2_PRote',
      'P1_PSabu', 'P2_PSabu', 'P1_PFlores', 'P2_PFlores',
      'P1_PAdsole', 'P2_PAdsole', 'P1_PAlpan', 'P2_PAlpan',
      'P1_PSumba', 'P2_PSumba'
    ]);
    p.Himbauan = flattenFields(p, ['Himbauan']).Himbauan;
    requireDate(p.ID_Tanggal, 'ID_Tanggal');
    // The frontend sends an object, let's map it to the database columns
    const query = `
      INSERT INTO database_prospek (
        tgl_id, forecaster, pantauan,
        timor_p1, timor_p2, rote_p1, rote_p2,
        sabu_p1, sabu_p2, flores_p1, flores_p2,
        adsole_p1, adsole_p2, alpan_p1, alpan_p2,
        sumba_p1, sumba_p2,
        peringatan, raw_json, status_qc, status_sosmed, nip
      ) VALUES (
        $1, $2, $3,
        $4, $5, $6, $7,
        $8, $9, $10, $11,
        $12, $13, $14, $15,
        $16, $17,
        $18, $19, $20, $21, $22
      )
      ON CONFLICT (tgl_id) DO UPDATE SET
        forecaster = EXCLUDED.forecaster,
        pantauan = EXCLUDED.pantauan,
        timor_p1 = EXCLUDED.timor_p1, timor_p2 = EXCLUDED.timor_p2,
        rote_p1 = EXCLUDED.rote_p1, rote_p2 = EXCLUDED.rote_p2,
        sabu_p1 = EXCLUDED.sabu_p1, sabu_p2 = EXCLUDED.sabu_p2,
        flores_p1 = EXCLUDED.flores_p1, flores_p2 = EXCLUDED.flores_p2,
        adsole_p1 = EXCLUDED.adsole_p1, adsole_p2 = EXCLUDED.adsole_p2,
        alpan_p1 = EXCLUDED.alpan_p1, alpan_p2 = EXCLUDED.alpan_p2,
        sumba_p1 = EXCLUDED.sumba_p1, sumba_p2 = EXCLUDED.sumba_p2,
        peringatan = EXCLUDED.peringatan,
        raw_json = EXCLUDED.raw_json,
        status_qc = EXCLUDED.status_qc,
        status_sosmed = EXCLUDED.status_sosmed,
        nip = EXCLUDED.nip
      RETURNING *, (xmax = 0) AS inserted
    `;

    // Map payload object to values array
    const values = [
      p.ID_Tanggal, p.Forecaster, p.Dinamika_Atmosfer,
      p.P1_PTimor, p.P2_PTimor, p.P1_PRote, p.P2_PRote,
      p.P1_PSabu, p.P2_PSabu, p.P1_PFlores, p.P2_PFlores,
      p.P1_PAdsole, p.P2_PAdsole, p.P1_PAlpan, p.P2_PAlpan,
      p.P1_PSumba, p.P2_PSumba,
      p.Himbauan, 
      JSON.stringify(flattenRawJson(p.RawJSON)),
      normalizeStatus(p.StatusQC, STATUS_QC, 'NEED QC', 'StatusQC'),
      normalizeStatus(p.StatusKirimSosmed, STATUS_SOSMED, 'Belum Terkirim', 'StatusKirimSosmed'),
      p.NIP || ''
    ];

    const result = await pool.query(query, values);
    await auditLog(req, 'weekly.save', { tglId: p.ID_Tanggal });
    const savedRow = result.rows[0];
    await recordActivity(req, {
      type: 'mingguan',
      row: savedRow,
      activity: savedRow?.inserted ? 'create' : 'update',
      description: savedRow?.inserted ? 'Dokumen dibuat' : 'Isi dokumen diperbarui',
      details: { statusQC: savedRow?.status_qc, forecaster: savedRow?.forecaster },
    });
    res.json({ status: 'success', message: 'Sukses Simpan Data Mingguan' });
  } catch (err) {
    console.error('Error saving weekly data:', err);
    handleRouteError(res, err);
  }
});

// GET /api/weekly/recent?exclude=YYYY-MM-DD — isian pantauan & peringatan dari 1–3 input
// terakhir untuk modal Cari Template (jumlah: productSettings.mingguan.recentInputCount).
router.get('/recent', requireAuth, recentHandler({
  productId: 'mingguan',
  table: 'database_prospek',
  columns: 'peringatan, raw_json',
  extract: (r) => {
    const pd = parseJson(r.raw_json).pantauanData || {};
    return {
      musim: pd.musim || '',
      regional: pd.regional || '',
      kelembaban: pd.kelembaban || '',
      sigWeather: Array.isArray(pd.sigWeather) ? pd.sigWeather : [],
      peringatan: r.peringatan,
    };
  },
}));

// GET /api/weekly/previous?before=YYYY-MM-DD — isian cuaca per pulau (raw_json.weatherData)
// dari prospek terakhir sebelum tanggal itu, untuk Input Cepat Mingguan. Hanya baca.
router.get('/previous', requireAuth, async (req, res) => {
  try {
    const before = String(req.query.before || '');
    requireDate(before, 'before');
    const { rows } = await pool.query(
      `SELECT to_char(tgl_id, 'YYYY-MM-DD') AS tgl_id, forecaster, raw_json
         FROM database_prospek WHERE tgl_id < $1 ORDER BY tgl_id DESC LIMIT 1`,
      [before]
    );
    if (!rows.length) return res.json({ exists: false });
    const wd = parseJson(rows[0].raw_json).weatherData;
    res.json({
      exists: true,
      data: {
        tglId: rows[0].tgl_id,
        forecaster: rows[0].forecaster || '',
        weatherData: wd && typeof wd === 'object' ? wd : null,
      },
    });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat prospek sebelumnya');
  }
});

// GET /api/weekly/recall?tglId=YYYY-MM-DD
router.get('/recall', async (req, res) => {
  try {
    const { tglId } = req.query;
    if (!tglId) return res.status(400).json({ exists: false });

    const { rows } = await pool.query(
      `SELECT
        to_char(tgl_id, 'YYYY-MM-DD') as tgl_id,
        forecaster, pantauan,
        timor_p1, timor_p2, rote_p1, rote_p2,
        sabu_p1, sabu_p2, flores_p1, flores_p2,
        adsole_p1, adsole_p2, alpan_p1, alpan_p2,
        sumba_p1, sumba_p2,
        peringatan, raw_json, status_qc, status_sosmed, nip,
        resume_url, previews_json, pdf_file_path
      FROM database_prospek WHERE tgl_id = $1`,
      [tglId]
    );

    if (rows.length === 0) return res.json({ exists: false });

    const r = rows[0];
    
    // Align indices with parseRecalledWeeklyData in client/src/utils/wilayahHelpers.js
    // and SosmedQCModal.jsx:
    const data = [
      r.tgl_id, r.forecaster, r.pantauan, r.peringatan, // 0-3
      r.timor_p1, r.timor_p2, r.rote_p1, r.rote_p2,     // 4-7
      r.sabu_p1, r.sabu_p2, r.flores_p1, r.flores_p2,   // 8-11
      r.adsole_p1, r.adsole_p2, r.alpan_p1, r.alpan_p2, // 12-15
      r.sumba_p1, r.sumba_p2, // indices 16, 17
      r.status_qc,      // index 18
      r.status_sosmed,  // index 19
      r.raw_json ? JSON.stringify(r.raw_json) : '{}', // index 20
      r.nip,            // index 21
      r.resume_url,     // index 22
      r.previews_json,  // index 23
      r.pdf_file_path   // index 24
    ];

    res.json({ exists: true, data });
  } catch (err) {
    console.error('Error recalling weekly data:', err);
    res.status(500).json({ exists: false, error: err.message });
  }
});

module.exports = router;
