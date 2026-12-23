const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');

const DEFAULT_FORMS = ['harian', 'mingguan', 'bandara', 'aerodrome', 'flight'];

// GET /api/auto-format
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
  const { word, format_type, applied_forms } = req.body;
  const forms = Array.isArray(applied_forms) && applied_forms.length > 0 ? applied_forms : DEFAULT_FORMS;
  try {
    const { rows } = await pool.query(
      'INSERT INTO auto_format_rules (word, format_type, applied_forms) VALUES ($1, $2, $3) RETURNING *',
      [word, format_type, JSON.stringify(forms)]
    );
    await auditLog(req, 'auto_format.create', { id: rows[0].id, word, format_type });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/auto-format/:id
router.put('/:id', requireAuth, async (req, res) => {
  const { word, format_type, applied_forms } = req.body;
  const forms = Array.isArray(applied_forms) && applied_forms.length > 0 ? applied_forms : DEFAULT_FORMS;
  try {
    const { rows } = await pool.query(
      'UPDATE auto_format_rules SET word = $1, format_type = $2, applied_forms = $3 WHERE id = $4 RETURNING *',
      [word, format_type, JSON.stringify(forms), req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Data not found' });
    await auditLog(req, 'auto_format.update', { id: req.params.id, word, format_type });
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
    await auditLog(req, 'auto_format.delete', { id: req.params.id });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
