const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');

// GET /api/quicklinks
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM dashboard_quick_links ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching quick links:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/quicklinks - Only admin
router.post('/', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only admins can add quick links' });
    }
    
    const { label, url, icon, color } = req.body;
    if (!label || !url) return res.status(400).json({ error: 'Label and URL are required' });
    
    const { rows } = await pool.query(
      `INSERT INTO dashboard_quick_links (label, url, icon, color) VALUES ($1, $2, $3, $4) RETURNING *`,
      [label, url, icon || 'Link', color || 'bg-slate-600/80 hover:bg-slate-600']
    );

    res.json(rows[0]);
  } catch (err) {
    console.error('Error adding quick link:', err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/quicklinks/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Unauthorized' });
    const { id } = req.params;
    await pool.query('DELETE FROM dashboard_quick_links WHERE id = $1', [id]);
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/quicklinks/:id
router.put('/:id', requireAuth, async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Unauthorized' });
    const { id } = req.params;
    const { label, url, icon, color } = req.body;
    
    const { rows } = await pool.query(
      `UPDATE dashboard_quick_links SET label = $1, url = $2, icon = $3, color = $4 WHERE id = $5 RETURNING *`,
      [label, url, icon, color, id]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
