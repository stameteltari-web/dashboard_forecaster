const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');

// GET /api/auto-format (Public for the editor to use)
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM auto_format_rules ORDER BY id');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auto-format
router.post('/', requireAuth, async (req, res) => {
  const { word, format_type } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO auto_format_rules (word, format_type) VALUES ($1, $2) RETURNING *',
      [word, format_type]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/auto-format/:id
router.put('/:id', requireAuth, async (req, res) => {
  const { word, format_type } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE auto_format_rules SET word = $1, format_type = $2 WHERE id = $3 RETURNING *',
      [word, format_type, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Data not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/auto-format/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM auto_format_rules WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Data not found' });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
