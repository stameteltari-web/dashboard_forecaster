const router = require('express').Router();
const pool = require('../db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { issueCsrfToken, resolveCookieSecure } = require('../middleware/csrfProtection');
const auditLog = require('../utils/auditLog');

const JWT_SECRET = process.env.JWT_SECRET;

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    // 1. Check if user exists
    const { rows } = await pool.query('SELECT * FROM admin_users WHERE username = $1', [username]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Username atau password salah' });
    }

    const user = rows[0];

    // 2. Verify password
    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      await auditLog({ user, ip: req.ip }, 'auth.login_failed');
      return res.status(401).json({ error: 'Username atau password salah' });
    }

    // 3. Generate JWT (support double/multiple roles)
    const userRoles = Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [user.role];
    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        role: user.role,
        roles: userRoles,
        division: user.division || 'FORECAST',
        team_role: user.team_role || 'NONE',
        display_name: user.display_name || null,
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    // 4. Set HttpOnly cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: resolveCookieSecure(req),
      sameSite: 'strict',
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    });
    const csrfToken = issueCsrfToken(res, req);

    // Update last login
    await pool.query('UPDATE admin_users SET last_login = NOW() WHERE id = $1', [user.id]);
    await auditLog({ user, ip: req.ip }, 'auth.login');

    res.json({
      message: 'Login sukses',
      csrfToken,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        roles: userRoles,
        division: user.division || 'FORECAST',
        team_role: user.team_role || 'NONE',
        display_name: user.display_name || null,
        avatar_path: user.avatar_path || null,
        nip: user.nip || null,
        ttd_path: user.ttd_path || null,
        is_active_schedule: user.is_active_schedule !== false,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Terjadi kesalahan pada server' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.clearCookie('csrfToken');
  res.json({ message: 'Logout sukses' });
});

// GET /api/auth/me
router.get('/me', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ authenticated: false });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const csrfToken = req.cookies.csrfToken || issueCsrfToken(res);
    // Fetch fresh profile data from DB
    const { rows } = await pool.query(
      'SELECT id, username, role, roles, division, team_role, display_name, avatar_path, motto, nip, ttd_path, is_active_schedule FROM admin_users WHERE id = $1',
      [decoded.id]
    );
    if (rows.length === 0) return res.status(401).json({ authenticated: false });
    const user = rows[0];
    if (!Array.isArray(user.roles) || user.roles.length === 0) {
      user.roles = [user.role];
    }
    res.json({ authenticated: true, csrfToken, user });
  } catch (err) {
    res.status(401).json({ authenticated: false });
  }
});

// GET /api/auth/forecasters - Public list of operational accounts (forecaster/observer/teknisi) for login dropdown
router.get('/forecasters', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, username, display_name, avatar_path, role, roles, division
       FROM admin_users
       WHERE (roles && ARRAY['forecaster', 'observer', 'teknisi']::TEXT[])
          OR role IN ('forecaster', 'observer', 'teknisi')
       ORDER BY COALESCE(display_name, username) ASC`
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching forecaster accounts:', err);
    res.status(500).json({ error: 'Gagal memuat daftar forecaster' });
  }
});

module.exports = router;
