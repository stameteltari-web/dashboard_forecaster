const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');

// GET /api/webhooks_admin
router.get('/', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM webhooks ORDER BY id');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/webhooks_admin
router.post('/', requireAuth, async (req, res) => {
  const { name, url, status } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO webhooks (name, url, status) VALUES ($1, $2, $3) RETURNING *',
      [name, url, status || 'active']
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/webhooks_admin/:id
router.put('/:id', requireAuth, async (req, res) => {
  const { name, url, status } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE webhooks SET name = $1, url = $2, status = $3 WHERE id = $4 RETURNING *',
      [name, url, status, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Data not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/webhooks_admin/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM webhooks WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Data not found' });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
