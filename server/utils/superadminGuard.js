const pool = require('../db');

/** Semua role akun, dari kolom roles[] atau role utama (baris DB maupun payload JWT). */
function rolesOf(user) {
  if (Array.isArray(user?.roles) && user.roles.length > 0) return user.roles;
  return user?.role ? [user.role] : [];
}

function isSuperadmin(user) {
  return rolesOf(user).includes('superadmin');
}

/**
 * Hanya superadmin yang boleh mengubah/menghapus akun ber-role superadmin.
 * Akun yang tidak ada dibiarkan lolos agar route membalas 404 sendiri.
 */
async function assertCanManageAccount(actor, targetId) {
  if (isSuperadmin(actor)) return;
  const { rows } = await pool.query('SELECT role, roles FROM admin_users WHERE id = $1', [targetId]);
  if (rows[0] && (rows[0].role === 'superadmin' || isSuperadmin(rows[0]))) {
    const err = new Error('Hanya superadmin yang dapat mengubah atau menghapus akun superadmin');
    err.statusCode = 403;
    throw err;
  }
}

module.exports = { isSuperadmin, assertCanManageAccount };
