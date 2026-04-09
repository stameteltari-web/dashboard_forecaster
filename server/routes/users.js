const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const bcrypt = require('bcryptjs');

// GET /api/users
router.get('/', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, username, role, created_at, last_login FROM admin_users ORDER BY id'
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/users (Create new Admin)
router.post('/', requireAuth, async (req, res) => {
  const { username, password, role } = req.body;
  try {
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      'INSERT INTO admin_users (username, password_hash, role) VALUES ($1, $2, $3) RETURNING id, username, role',
      [username, hash, role || 'admin']
    );
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Username sudah digunakan' });
    }
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/users/:id (Update password/role)
router.put('/:id', requireAuth, async (req, res) => {
  const { password, role } = req.body;
  try {
    let query, params;
    if (password) {
      const hash = await bcrypt.hash(password, 10);
      query = 'UPDATE admin_users SET password_hash = $1, role = $2 WHERE id = $3 RETURNING id, username, role';
      params = [hash, role || 'admin', req.params.id];
    } else {
      query = 'UPDATE admin_users SET role = $1 WHERE id = $2 RETURNING id, username, role';
      params = [role || 'admin', req.params.id];
    }
    
    const { rows } = await pool.query(query, params);
    if (rows.length === 0) return res.status(404).json({ error: 'User tidak ditemukan' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/users/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    // Prevent deleting self
    if (parseInt(req.params.id) === req.user.id) {
      return res.status(400).json({ error: 'Tidak dapat menghapus akun Anda sendiri' });
    }
    const { rowCount } = await pool.query('DELETE FROM admin_users WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'User tidak ditemukan' });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
