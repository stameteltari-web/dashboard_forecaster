const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');

// GET /api/templates
router.get('/', async (req, res) => {
  try {
    const { productId } = req.query;
    const { rows } = productId
      ? await pool.query(
          'SELECT category, text, product_id FROM templates WHERE product_id = $1 ORDER BY category, id',
          [productId]
        )
      : await pool.query('SELECT category, text, product_id FROM templates ORDER BY category, id');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching templates:', err);
    res.status(500).json({ error: err.message });
  }
});

// ---- ADMIN ROUTES ----

router.get('/all', requireAuth, async (req, res) => {
  try {
    const { productId } = req.query;
    const { rows } = productId
      ? await pool.query(
          'SELECT id, category, text, product_id FROM templates WHERE product_id = $1 ORDER BY category, id',
          [productId]
        )
      : await pool.query('SELECT id, category, text, product_id FROM templates ORDER BY category, id');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAuth, async (req, res) => {
  const { category, text, product_id = 'harian' } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO templates (category, text, product_id) VALUES ($1, $2, $3) RETURNING *',
      [category, text, product_id]
    );
    await auditLog(req, 'templates.create', { id: rows[0].id, category, product_id });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  const { category, text, product_id } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE templates SET category = $1, text = $2, product_id = COALESCE($3, product_id) WHERE id = $4 RETURNING *',
      [category, text, product_id || null, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Data not found' });
    await auditLog(req, 'templates.update', { id: req.params.id, category, product_id });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM templates WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Data not found' });
    await auditLog(req, 'templates.delete', { id: req.params.id });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
