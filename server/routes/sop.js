const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');

// GET /api/sop - replaces GAS getDynamicSOP()
router.get('/', async (req, res) => {
  try {
    // Determine current shift based on WITA (GMT+8)
    const now = new Date();
    const witaHour = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Makassar' })).getHours();

    let currentShift = 'Malam';
    if (witaHour >= 7 && witaHour < 13) currentShift = 'Pagi';
    else if (witaHour >= 13 && witaHour < 19) currentShift = 'Siang';

    const { rows } = await pool.query(
      'SELECT task FROM config_sop WHERE shift = $1 ORDER BY id',
      [currentShift]
    );

    res.json({
      shift: currentShift,
      tasks: rows.map(r => r.task)
    });
  } catch (err) {
    console.error('Error fetching SOP:', err);
    res.status(500).json({ error: err.message });
  }
});

// ---- ADMIN ROUTES ----

// GET /api/sop/all - Get all SOPs for Admin
router.get('/all', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, shift, task FROM config_sop ORDER BY shift, id');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/sop (Create)
router.post('/', requireAuth, async (req, res) => {
  const { shift, task } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO config_sop (shift, task) VALUES ($1, $2) RETURNING *',
      [shift, task]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/sop/:id (Update)
router.put('/:id', requireAuth, async (req, res) => {
  const { shift, task } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE config_sop SET shift = $1, task = $2 WHERE id = $3 RETURNING *',
      [shift, task, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Data not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/sop/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM config_sop WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Data not found' });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
