const { deleteClip } = require('../services/alarmClip');
const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const bcrypt = require('bcryptjs');
const auditLog = require('../utils/auditLog');
const { normalizeRole, normalizeRoles, handleRouteError } = require('../utils/security');
const { isSuperadmin, assertCanManageAccount } = require('../utils/superadminGuard');

const OPERATIONAL_ROLES = new Set(['forecaster', 'observer', 'teknisi']);

// GET /api/users
router.get('/', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, username, role, roles, division, team_role, is_active_schedule,
              display_name, avatar_path, motto, nip, ttd_path, created_at, last_login
       FROM admin_users ORDER BY id`
    );
    res.json(rows.map((u) => ({
      ...u,
      roles: Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role],
    })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/users (Create new user with support for multi-role, division, teknisi, observer)
router.post('/', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { username, password, role, roles, nip, display_name, division, team_role, is_active_schedule } = req.body;
  try {
    if (!username || !password) {
      return res.status(400).json({ status: 'error', error: 'Username dan password wajib diisi' });
    }
    const targetRoles = normalizeRoles(roles, role || 'forecaster');
    const isSuper = isSuperadmin(req.user);

    if (!isSuper && targetRoles.includes('superadmin')) {
      return res.status(403).json({ status: 'error', error: 'Hanya superadmin yang dapat menetapkan role superadmin' });
    }

    const primaryRole = targetRoles.find((r) => OPERATIONAL_ROLES.has(r)) || targetRoles[0];
    const hasOperational = targetRoles.some((r) => OPERATIONAL_ROLES.has(r));
    const userDivision = division || (
      targetRoles.includes('teknisi') ? 'TEKNISI' :
      targetRoles.includes('observer') ? 'OBSERVASI' :
      targetRoles.includes('forecaster') ? 'FORECAST' : 'MANAJEMEN'
    );
    const activeSchedule = typeof is_active_schedule === 'boolean' ? is_active_schedule : hasOperational;

    const hash = await bcrypt.hash(password, 10);
    const userNip = hasOperational ? (nip || null) : null;
    const { rows } = await pool.query(
      `INSERT INTO admin_users (username, password_hash, role, roles, nip, display_name, division, team_role, is_active_schedule)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, username, role, roles, nip, display_name, division, team_role, is_active_schedule`,
      [username, hash, primaryRole, targetRoles, userNip, display_name || null, userDivision, team_role || 'NONE', activeSchedule]
    );
    if (hasOperational) {
      await pool.query(
        'INSERT INTO forecasters (name, nip) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [display_name || username, userNip]
      );
    }
    await auditLog(req, 'users.create', { username, role: primaryRole, roles: targetRoles });
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({ error: 'Username sudah digunakan' });
    }
    handleRouteError(res, err);
  }
});

// PUT /api/users/:id (Update password/roles/division/team_role/nip)
router.put('/:id', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  const { password, role, roles, nip, display_name, division, team_role, is_active_schedule } = req.body;
  try {
    const targetRoles = normalizeRoles(roles, role);
    const isSuper = isSuperadmin(req.user);

    if (!isSuper && targetRoles.includes('superadmin')) {
      return res.status(403).json({ status: 'error', error: 'Hanya superadmin yang dapat mengelola role superadmin' });
    }
    await assertCanManageAccount(req.user, req.params.id);

    const primaryRole = targetRoles.find((r) => OPERATIONAL_ROLES.has(r)) || targetRoles[0];
    const hasOperational = targetRoles.some((r) => OPERATIONAL_ROLES.has(r));
    const activeSchedule = typeof is_active_schedule === 'boolean' ? is_active_schedule : hasOperational;
    const userNip = nip || null;

    let query, params;
    if (password) {
      const hash = await bcrypt.hash(password, 10);
      query = `UPDATE admin_users
               SET password_hash = $1, role = $2, roles = $3, nip = $4,
                   display_name = COALESCE($5, display_name),
                   division = COALESCE($6, division),
                   team_role = COALESCE($7, team_role),
                   is_active_schedule = $8
               WHERE id = $9
               RETURNING id, username, role, roles, nip, display_name, division, team_role, is_active_schedule, ttd_path`;
      params = [hash, primaryRole, targetRoles, userNip, display_name || null, division || null, team_role || null, activeSchedule, req.params.id];
    } else {
      query = `UPDATE admin_users
               SET role = $1, roles = $2, nip = $3,
                   display_name = COALESCE($4, display_name),
                   division = COALESCE($5, division),
                   team_role = COALESCE($6, team_role),
                   is_active_schedule = $7
               WHERE id = $8
               RETURNING id, username, role, roles, nip, display_name, division, team_role, is_active_schedule, ttd_path`;
      params = [primaryRole, targetRoles, userNip, display_name || null, division || null, team_role || null, activeSchedule, req.params.id];
    }

    const { rows } = await pool.query(query, params);
    if (rows.length === 0) return res.status(404).json({ error: 'User tidak ditemukan' });
    if (hasOperational) {
      const fcName = rows[0].display_name || rows[0].username;
      await pool.query(
        'UPDATE forecasters SET nip = $1 WHERE UPPER(TRIM(name)) = UPPER(TRIM($2))',
        [userNip, fcName]
      );
    }
    await auditLog(req, 'users.update', {
      id: req.params.id,
      username: rows[0].username,
      role: primaryRole,
      roles: targetRoles,
      password_changed: Boolean(password),
    });
    res.json(rows[0]);
  } catch (err) {
    handleRouteError(res, err);
  }
});

// DELETE /api/users/:id
router.delete('/:id', requireAuth, requireRole('superadmin', 'admin'), async (req, res) => {
  try {
    // Prevent deleting self
    if (parseInt(req.params.id) === req.user.id) {
      return res.status(400).json({ error: 'Tidak dapat menghapus akun Anda sendiri' });
    }
    await assertCanManageAccount(req.user, req.params.id);
    // admin can only delete forecaster accounts
    if (!isSuperadmin(req.user)) {
      const { rows } = await pool.query('SELECT role FROM admin_users WHERE id = $1', [req.params.id]);
      if (rows.length > 0 && rows[0].role !== 'forecaster') {
        return res.status(403).json({ error: 'Admin hanya bisa menghapus akun forecaster' });
      }
    }
    const { rows: deleted, rowCount } = await pool.query('DELETE FROM admin_users WHERE id = $1 RETURNING username', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'User tidak ditemukan' });
    await deleteClip(Number(req.params.id));
    await auditLog(req, 'users.delete', { id: req.params.id, username: deleted[0].username });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    handleRouteError(res, err);
  }
});

module.exports = router;
