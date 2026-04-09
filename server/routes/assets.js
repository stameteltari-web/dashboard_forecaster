const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');

// GET /api/assets (Public)
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM assets LIMIT 1');
    res.json(rows[0] || {});
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/assets (Admin only - Upsert)
router.post('/', requireAuth, async (req, res) => {
  const { angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara } = req.body;
  try {
    // We only ever maintain one row of assets
    const { rows: existing } = await pool.query('SELECT id FROM assets LIMIT 1');
    
    let result;
    if (existing.length > 0) {
      result = await pool.query(
        `UPDATE assets 
         SET angin_3000ft=$1, angin_3000ft_h1=$2, mjo=$3, olr=$4, sst_analysis=$5, tekanan_udara=$6, updated_at=NOW() 
         WHERE id=$7 RETURNING *`,
        [angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara, existing[0].id]
      );
    } else {
      result = await pool.query(
        `INSERT INTO assets (angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara) 
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [angin_3000ft, angin_3000ft_h1, mjo, olr, sst_analysis, tekanan_udara]
      );
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
