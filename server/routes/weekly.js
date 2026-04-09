const router = require('express').Router();
const pool = require('../db');

// POST /api/weekly/save - replaces GAS saveWeeklyFlat(payload)
router.post('/save', async (req, res) => {
  try {
    const p = req.body;
    // Payload format: [tgl, fc, pantauan, ...14 flat data..., peringatan, rawJSON, statusQC]
    const query = `
      INSERT INTO database_prospek (
        tgl_id, forecaster, pantauan,
        timor_p1, timor_p2, rote_p1, rote_p2,
        sabu_p1, sabu_p2, flores_p1, flores_p2,
        adsole_p1, adsole_p2, alpan_p1, alpan_p2,
        sumba_p1, sumba_p2,
        peringatan, raw_json, status_qc
      ) VALUES (
        $1, $2, $3,
        $4, $5, $6, $7,
        $8, $9, $10, $11,
        $12, $13, $14, $15,
        $16, $17,
        $18, $19, $20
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
        status_qc = EXCLUDED.status_qc
    `;

    // p is an array: [tgl, fc, pantauan, t_p1, t_p2, r_p1, r_p2, s_p1, s_p2, f_p1, f_p2, a_p1, a_p2, al_p1, al_p2, su_p1, su_p2, warning, rawJSON, statusQC]
    const values = [
      p[0], p[1], p[2],
      p[3], p[4], p[5], p[6],
      p[7], p[8], p[9], p[10],
      p[11], p[12], p[13], p[14],
      p[15], p[16],
      p[17], p[18], p[19] || 'NEED QC'
    ];

    await pool.query(query, values);
    res.json({ message: 'Sukses' });
  } catch (err) {
    console.error('Error saving weekly data:', err);
    res.status(500).json({ error: err.message });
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
        peringatan, raw_json, status_qc, status_sosmed
      FROM database_prospek WHERE tgl_id = $1`,
      [tglId]
    );

    if (rows.length === 0) return res.json({ exists: false });

    const r = rows[0];
    const data = [
      r.tgl_id, r.forecaster, r.pantauan,
      r.timor_p1, r.timor_p2, r.rote_p1, r.rote_p2,
      r.sabu_p1, r.sabu_p2, r.flores_p1, r.flores_p2,
      r.adsole_p1, r.adsole_p2, r.alpan_p1, r.alpan_p2,
      r.sumba_p1, r.sumba_p2,
      r.peringatan,
      r.raw_json ? JSON.stringify(r.raw_json) : '{}',
      r.status_qc, r.status_sosmed
    ];

    res.json({ exists: true, data });
  } catch (err) {
    console.error('Error recalling weekly data:', err);
    res.status(500).json({ exists: false, error: err.message });
  }
});

module.exports = router;
