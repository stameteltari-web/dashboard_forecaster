const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');

// GET /api/forecasters
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, nip, ttd_path as ttd FROM forecasters ORDER BY name'
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching forecasters:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/forecasters (Create)
router.post('/', requireAuth, async (req, res) => {
  const { name, nip, ttd } = req.body;
  try {
    const { rows } = await pool.query(
      'INSERT INTO forecasters (name, nip, ttd_path) VALUES ($1, $2, $3) RETURNING id, name, nip, ttd_path as ttd',
      [name, nip, ttd]
    );
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/forecasters/batch (Bulk Replace/Update)
router.post('/batch', requireAuth, async (req, res) => {
  const { forecasters } = req.body; // Array of {name, nip, ttd}
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // For simplicity in this admin tool, we'll clear and re-insert 
    // OR we could do a more complex upsert. Clear/Re-insert is common for small lists like forecasters.
    await client.query('DELETE FROM forecasters');
    
    const results = [];
    for (const f of forecasters) {
      const { rows } = await client.query(
        'INSERT INTO forecasters (name, nip, ttd_path) VALUES ($1, $2, $3) RETURNING id, name, nip, ttd_path as ttd',
        [f.name, f.nip, f.ttd]
      );
      results.push(rows[0]);
    }
    
    await client.query('COMMIT');
    res.json(results);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Batch error:', err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// PUT /api/forecasters/:id (Update)
router.put('/:id', requireAuth, async (req, res) => {
  const { name, nip, ttd } = req.body;
  try {
    const { rows } = await pool.query(
      'UPDATE forecasters SET name = $1, nip = $2, ttd_path = $3 WHERE id = $4 RETURNING id, name, nip, ttd_path as ttd',
      [name, nip, ttd, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Forecaster not found' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/forecasters/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM forecasters WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Forecaster not found' });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
