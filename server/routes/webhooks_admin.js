const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');

// GET /api/webhooks_admin
router.get('/', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM webhooks ORDER BY id');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/webhooks_admin
router.post('/', requireAuth, requireRole('superadmin'), async (req, res) => {
  const { name, url, status } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO webhooks (name, url, status) VALUES ($1, $2, $3) RETURNING *',
      [name, url, status || 'active']
    );
    await auditLog(req, 'webhooks.create', { name, status: status || 'active' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/webhooks_admin/:id
router.put('/:id', requireAuth, requireRole('superadmin'), async (req, res) => {
  const { name, url, status } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE webhooks SET name = $1, url = $2, status = $3 WHERE id = $4 RETURNING *',
      [name, url, status, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Data not found' });
    await auditLog(req, 'webhooks.update', { id: req.params.id, name, status });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/webhooks_admin/:id
router.delete('/:id', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM webhooks WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Data not found' });
    await auditLog(req, 'webhooks.delete', { id: req.params.id });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET alamat bawaan yang dipakai selama belum ada di daftar
router.get('/defaults', requireAuth, requireRole('superadmin'), (req, res) => {
  res.json({ waObserver: require('../services/waObserverService').DEFAULT_URL });
});

module.exports = router;
