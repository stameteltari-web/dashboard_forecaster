const router = require('express').Router();
const pool = require('../db');
const bcrypt = require('bcryptjs');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { labelOf } = require('../config/auditActions');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Configure multer for avatar uploads
const avatarDir = path.join(__dirname, '..', 'uploads', 'avatars');
if (!fs.existsSync(avatarDir)) fs.mkdirSync(avatarDir, { recursive: true });

const imageFilter = (req, file, cb) => {
  const allowed = /\.(jpg|jpeg|png|webp)$/i;
  if (allowed.test(path.extname(file.originalname))) {
    cb(null, true);
  } else {
    cb(new Error('Hanya file gambar (JPG, PNG, WEBP) yang diizinkan'));
  }
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, avatarDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname) || '.jpg';
      cb(null, `avatar_${req.user.id}_${Date.now()}${ext}`);
    }
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: imageFilter
});

const uploadTtd = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: imageFilter
});

// Sync forecaster data to forecasters table for PDF/Sosmed generation
async function syncForecasterTable(name, nip, ttdPath) {
  if (!name) return;
  const { rows } = await pool.query(
    'SELECT id FROM forecasters WHERE UPPER(TRIM(name)) = UPPER(TRIM($1)) LIMIT 1',
    [name]
  );
  if (rows.length > 0) {
    await pool.query(
      'UPDATE forecasters SET name = $1, nip = COALESCE($2, nip), ttd_path = COALESCE($3, ttd_path) WHERE id = $4',
      [name, nip ?? null, ttdPath ?? null, rows[0].id]
    );
  } else {
    await pool.query(
      'INSERT INTO forecasters (name, nip, ttd_path) VALUES ($1, $2, $3)',
      [name, nip || null, ttdPath || null]
    );
  }
}

// GET /api/profile - Get own profile
router.get('/', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, username, role, display_name, avatar_path, motto, nip, ttd_path, created_at, last_login FROM admin_users WHERE id = $1',
      [req.user.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'User tidak ditemukan' });
    res.json(rows[0]);
  } catch (err) {
    console.error('Error fetching profile:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/profile/activity?page= - Aktivitas akun sendiri dari audit log (tanpa IP dan rincian)
router.get('/activity', requireAuth, async (req, res) => {
  try {
    const size = 20;
    const page = Math.min(Math.max(parseInt(req.query.page, 10) || 1, 1), 10000);
    const { rows } = await pool.query(
      'SELECT id, action, created_at FROM audit_logs WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3',
      [req.user.id, size + 1, (page - 1) * size]
    );
    res.json({
      items: rows.slice(0, size).map((r) => ({ id: r.id, label: labelOf(r.action), at: r.created_at })),
      page,
      hasMore: rows.length > size,
    });
  } catch (err) {
    console.error('Error fetching profile activity:', err);
    res.status(500).json({ error: 'Gagal memuat aktivitas' });
  }
});

// PUT /api/profile - Update own profile (display_name, nip, motto, password)
router.put('/', requireAuth, async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    // Hanya field yang dikirim yang diubah; ganti password tidak menyentuh nama, NIP, atau motto.
    const fields = {};
    for (const key of ['display_name', 'nip', 'motto']) if (req.body[key] !== undefined) fields[key] = req.body[key] || null;

    // If changing password, verify current password first
    if (new_password) {
      if (!current_password) {
        return res.status(400).json({ error: 'Password saat ini diperlukan untuk mengubah password' });
      }

      const { rows: userRows } = await pool.query(
        'SELECT password_hash FROM admin_users WHERE id = $1',
        [req.user.id]
      );
      if (userRows.length === 0) return res.status(404).json({ error: 'User tidak ditemukan' });

      const isValid = await bcrypt.compare(current_password, userRows[0].password_hash);
      if (!isValid) {
        return res.status(400).json({ error: 'Password saat ini salah' });
      }

      if (new_password.length < 6) {
        return res.status(400).json({ error: 'Password baru minimal 6 karakter' });
      }

      fields.password_hash = await bcrypt.hash(new_password, 10);
    }

    const columns = Object.keys(fields);
    if (columns.length) {
      await pool.query(
        `UPDATE admin_users SET ${columns.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = $${columns.length + 1}`,
        [...Object.values(fields), req.user.id]
      );
    }

    const { rows } = await pool.query(
      'SELECT id, username, role, display_name, avatar_path, motto, nip, ttd_path FROM admin_users WHERE id = $1',
      [req.user.id]
    );

    if (rows[0]?.role === 'forecaster') {
      await syncForecasterTable(rows[0].display_name || rows[0].username, rows[0].nip, rows[0].ttd_path);
    }

    await auditLog(req, new_password ? 'profile.password_change' : 'profile.update');
    res.json({ message: 'Profil berhasil diperbarui', user: rows[0] });
  } catch (err) {
    console.error('Error updating profile:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/profile/avatar - Upload avatar
router.post('/avatar', requireAuth, upload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'File gambar diperlukan' });

    const avatarUrl = `/uploads/avatars/${req.file.filename}`;

    // Delete old avatar file if it's inside /uploads/avatars/
    const { rows: oldRows } = await pool.query(
      'SELECT avatar_path FROM admin_users WHERE id = $1',
      [req.user.id]
    );
    if (oldRows[0]?.avatar_path && oldRows[0].avatar_path.startsWith('/uploads/avatars/')) {
      const oldPath = path.join(__dirname, '..', oldRows[0].avatar_path);
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    }

    await pool.query(
      'UPDATE admin_users SET avatar_path = $1 WHERE id = $2',
      [avatarUrl, req.user.id]
    );

    res.json({ message: 'Avatar berhasil diperbarui', avatar_path: avatarUrl });
  } catch (err) {
    console.error('Error uploading avatar:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/profile/ttd - Upload TTD (signature) image
router.post('/ttd', requireAuth, uploadTtd.single('ttd'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'File gambar TTD diperlukan' });

    const mime = req.file.mimetype || 'image/png';
    const ttdUrl = `data:${mime};base64,${req.file.buffer.toString('base64')}`;

    // Delete old TTD file if it's inside /uploads/ttd/
    const { rows: oldRows } = await pool.query(
      'SELECT ttd_path, display_name, username, role, nip FROM admin_users WHERE id = $1',
      [req.user.id]
    );
    if (oldRows[0]?.ttd_path && oldRows[0].ttd_path.startsWith('/uploads/ttd/')) {
      const oldPath = path.join(__dirname, '..', oldRows[0].ttd_path);
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
    }

    await pool.query(
      'UPDATE admin_users SET ttd_path = $1 WHERE id = $2',
      [ttdUrl, req.user.id]
    );

    if (oldRows[0]?.role === 'forecaster') {
      await syncForecasterTable(oldRows[0].display_name || oldRows[0].username, oldRows[0].nip, ttdUrl);
    }

    await auditLog(req, 'profile.ttd_upload');
    res.json({ message: 'TTD berhasil diunggah', ttd_path: ttdUrl });
  } catch (err) {
    console.error('Error uploading TTD:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
