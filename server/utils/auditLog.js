const pool = require('../db');

async function auditLog(req, action, details = {}) {
  try {
    await pool.query(
      `INSERT INTO audit_logs (user_id, username, action, details, ip_address)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        req.user?.id || null,
        req.user?.username || 'system',
        action,
        JSON.stringify(details),
        req.ip || null,
      ]
    );
  } catch (err) {
    console.warn('[audit] skipped:', err.message);
  }
}

module.exports = auditLog;
