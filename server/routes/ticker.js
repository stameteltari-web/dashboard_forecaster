const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');

// GET /api/ticker
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM dashboard_ticker WHERE is_active = TRUE ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching ticker:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/ticker/admin - Get all including inactive
router.get('/admin', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Unauthorized' });
    }
    const { rows } = await pool.query('SELECT * FROM dashboard_ticker ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching all ticker:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ticker
router.post('/', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can add ticker messages' });
    }
    
    const { content } = req.body;
    if (!content) return res.status(400).json({ error: 'Content is required' });
    
    const { rows } = await pool.query(
      `INSERT INTO dashboard_ticker (content) VALUES ($1) RETURNING *`,
      [content]
    );

    res.json(rows[0]);
  } catch (err) {
    console.error('Error adding ticker:', err);
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/ticker/:id/toggle
router.patch('/:id/toggle', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Unauthorized' });
    const { id } = req.params;
    const { rows } = await pool.query(
      'UPDATE dashboard_ticker SET is_active = NOT is_active WHERE id = $1 RETURNING *',
      [id]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/ticker/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Unauthorized' });
    const { id } = req.params;
    await pool.query('DELETE FROM dashboard_ticker WHERE id = $1', [id]);
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
