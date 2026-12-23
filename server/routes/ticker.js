const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const requireRole = require('../middleware/requireRole');

// GET /api/ticker - public (active ticker messages)
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM dashboard_ticker WHERE is_active = TRUE ORDER BY id ASC');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching ticker:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/ticker/personal - get logged-in forecaster's motto as ticker item
router.get('/personal', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT motto FROM admin_users WHERE id = $1 AND motto IS NOT NULL AND motto != \'\'',
      [req.user.id]
    );
    res.json(rows.length > 0 ? { motto: rows[0].motto } : { motto: null });
  } catch (err) {
    console.error('Error fetching personal ticker:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/ticker/admin - Get all including inactive (admin/superadmin only)
router.get('/admin', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM dashboard_ticker ORDER BY id DESC');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching all ticker:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/ticker (admin/superadmin only)
router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { content } = req.body;
    if (!content) return res.status(400).json({ error: 'Content is required' });
    
    const { rows } = await pool.query(
      `INSERT INTO dashboard_ticker (content) VALUES ($1) RETURNING *`,
      [content]
    );

    await auditLog(req, 'ticker.create', { id: rows[0].id, content });
    res.json(rows[0]);
  } catch (err) {
    console.error('Error adding ticker:', err);
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/ticker/:id/toggle (admin/superadmin only)
router.patch('/:id/toggle', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await pool.query(
      'UPDATE dashboard_ticker SET is_active = NOT is_active WHERE id = $1 RETURNING *',
      [id]
    );
    if (rows[0]) await auditLog(req, 'ticker.toggle', { id, is_active: rows[0].is_active, content: rows[0].content });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/ticker/:id (admin/superadmin only)
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM dashboard_ticker WHERE id = $1', [id]);
    await auditLog(req, 'ticker.delete', { id: req.params.id });
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
