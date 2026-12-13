const ALLOWED_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'br', 'p', 'ul', 'ol', 'li']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_QC = new Set(['NEED QC', 'QC PASS', 'REJECTED', 'REVISION']);
const STATUS_SOSMED = new Set(['Belum Terkirim', 'On Process', 'Ready for QC', 'Sending', 'Terkirim', 'ERROR', 'Belum Dikonfirmasi']);
const ROLES = new Set(['admin', 'superadmin', 'forecaster', 'observer', 'teknisi']);

function sanitizeHtml(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?([a-zA-Z0-9-]+)(?:\s[^>]*)?>/g, (match, rawTag) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) return '';
      return match.startsWith('</') ? `</${tag}>` : `<${tag}>`;
    });
}

function sanitizeFields(payload, fields) {
  const next = { ...payload };
  fields.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(next, field)) {
      next[field] = sanitizeHtml(next[field]);
    }
  });
  return next;
}

function requireDate(value, name = 'tglId') {
  if (typeof value !== 'string' || !DATE_RE.test(value)) {
    const err = new Error(`${name} must use YYYY-MM-DD format`);
    err.statusCode = 400;
    throw err;
  }
}

function normalizeRole(role) {
  if (!role) return 'admin';
  if (!ROLES.has(role)) {
    const err = new Error('Invalid role');
    err.statusCode = 400;
    throw err;
  }
  return role;
}

function normalizeRoles(rolesInput, fallbackRole) {
  let list = Array.isArray(rolesInput) ? rolesInput : (fallbackRole ? [fallbackRole] : ['forecaster']);
  list = [...new Set(list.map((r) => String(r || '').trim()).filter(Boolean))];
  if (list.length === 0) list = [normalizeRole(fallbackRole)];
  list.forEach((r) => normalizeRole(r));
  return list;
}

function normalizeStatus(value, allowed, fallback, name) {
  const status = value || fallback;
  if (!allowed.has(status)) {
    const err = new Error(`Invalid ${name}`);
    err.statusCode = 400;
    throw err;
  }
  return status;
}

function handleRouteError(res, err, publicMessage = 'Terjadi kesalahan pada server') {
  const status = err.statusCode || 500;
  if (status >= 500) console.error(err);
  return res.status(status).json({
    status: 'error',
    error: process.env.NODE_ENV === 'production' && status >= 500 ? publicMessage : err.message,
  });
}

module.exports = {
  sanitizeHtml,
  sanitizeFields,
  requireDate,
  normalizeRole,
  normalizeRoles,
  normalizeStatus,
  STATUS_QC,
  STATUS_SOSMED,
  ROLES,
  handleRouteError,
};
