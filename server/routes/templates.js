const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');

// GET /api/templates - replaces GAS getTemplates()
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT category, text FROM templates ORDER BY category, id'
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching templates:', err);
    res.status(500).json({ error: err.message });
  }
});

// ---- ADMIN ROUTES ----

router.get('/all', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, category, text FROM templates ORDER BY category, id');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAuth, async (req, res) => {
  const { category, text } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO templates (category, text) VALUES ($1, $2) RETURNING *',
      [category, text]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  const { category, text } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE templates SET category = $1, text = $2 WHERE id = $3 RETURNING *',
      [category, text, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Data not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM templates WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Data not found' });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
