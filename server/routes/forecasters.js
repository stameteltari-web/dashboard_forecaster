const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const ttdDir = path.join(__dirname, '..', 'uploads', 'ttd');
if (!fs.existsSync(ttdDir)) fs.mkdirSync(ttdDir, { recursive: true });

const uploadTtd = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, ttdDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname) || '.png';
      cb(null, `ttd_${req.params.id}_${Date.now()}${ext}`);
    }
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /\.(jpg|jpeg|png|webp)$/i;
    if (allowed.test(path.extname(file.originalname))) {
      cb(null, true);
    } else {
      cb(new Error('Hanya file gambar (JPG, PNG, WEBP) yang diizinkan'));
    }
  }
});

async function syncForecasterTable(name, nip, ttdPath) {
  if (!name) return;
  const { rows } = await pool.query(
    'SELECT id FROM forecasters WHERE UPPER(TRIM(name)) = UPPER(TRIM($1)) LIMIT 1',
    [name]
  );
  if (rows.length > 0) {
    await pool.query(
      'UPDATE forecasters SET name = $1, nip = $2, ttd_path = COALESCE($3, ttd_path) WHERE id = $4',
      [name, nip || null, ttdPath ?? null, rows[0].id]
    );
  } else {
    await pool.query(
      'INSERT INTO forecasters (name, nip, ttd_path) VALUES ($1, $2, $3)',
      [name, nip || null, ttdPath || null]
    );
  }
}

// GET /api/forecasters - Returns all forecaster/observer accounts (excluding admin/superadmin)
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, username, COALESCE(display_name, username) AS name, nip, ttd_path AS ttd, is_active_schedule
       FROM admin_users
       WHERE role = 'forecaster'
       ORDER BY COALESCE(display_name, username) ASC`
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching forecasters:', err);
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/forecasters/:id (Update forecaster name/nip/ttd by admin/superadmin)
router.put('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const { name, nip, ttd } = req.body;
  try {
    const { rows } = await pool.query(
      `UPDATE admin_users
       SET display_name = COALESCE($1, display_name),
           nip = $2,
           ttd_path = COALESCE($3, ttd_path)
       WHERE id = $4 AND role = 'forecaster'
       RETURNING id, username, COALESCE(display_name, username) AS name, nip, ttd_path AS ttd`,
      [name || null, nip || null, ttd !== undefined ? (ttd || null) : null, req.params.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Forecaster tidak ditemukan' });

    await syncForecasterTable(rows[0].name, rows[0].nip, rows[0].ttd);
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/forecasters/:id/ttd (Upload TTD image for a forecaster by admin/superadmin)
router.post('/:id/ttd', requireAuth, requireRole('admin'), uploadTtd.single('ttd'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'File gambar TTD diperlukan' });
    const ttdUrl = `/uploads/ttd/${req.file.filename}`;

    const { rows: oldRows } = await pool.query(
      `SELECT ttd_path, COALESCE(display_name, username) AS name, nip
       FROM admin_users WHERE id = $1 AND role = 'forecaster'`,
      [req.params.id]
    );
    if (oldRows.length === 0) return res.status(404).json({ error: 'Forecaster tidak ditemukan' });

    if (oldRows[0].ttd_path && oldRows[0].ttd_path.startsWith('/uploads/ttd/')) {
      const oldPath = path.join(__dirname, '..', oldRows[0].ttd_path);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }

    await pool.query('UPDATE admin_users SET ttd_path = $1 WHERE id = $2', [ttdUrl, req.params.id]);
    await syncForecasterTable(oldRows[0].name, oldRows[0].nip, ttdUrl);

    res.json({ message: 'TTD berhasil diunggah', ttd: ttdUrl });
  } catch (err) {
    console.error('Error uploading forecaster TTD:', err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/forecasters/:id
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM admin_users WHERE id = $1 AND role = 'forecaster'`,
      [req.params.id]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Forecaster tidak ditemukan' });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
