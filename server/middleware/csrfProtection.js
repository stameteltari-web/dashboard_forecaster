const crypto = require('crypto');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const EXEMPT_PATHS = new Set([
  '/api/auth/login',
  '/api/webhook/callback',
  '/api/sosmed/callback',
  '/api/sosmed/finalize',
  '/api/sosmed/publish-callback',
  '/api/taf-db/webhook',
  '/api/metar-db/webhook',
]);

function resolveCookieSecure(req) {
  if (process.env.COOKIE_SECURE !== undefined && process.env.COOKIE_SECURE !== '') {
    return process.env.COOKIE_SECURE === 'true';
  }
  if (!req) return false;
  return Boolean(req.secure || req.get('x-forwarded-proto') === 'https');
}

function issueCsrfToken(res, req) {
  const token = crypto.randomBytes(32).toString('hex');
  res.cookie('csrfToken', token, {
    httpOnly: false,
    secure: resolveCookieSecure(req),
    sameSite: 'strict',
    maxAge: 24 * 60 * 60 * 1000,
  });
  return token;
}

function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method) || EXEMPT_PATHS.has(req.path)) {
    return next();
  }

  if (!req.cookies.token) {
    return next();
  }

  const cookieToken = req.cookies.csrfToken;
  const headerToken = req.get('x-csrf-token');
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return res.status(403).json({ status: 'error', error: 'CSRF token invalid' });
  }
  next();
}

module.exports = { csrfProtection, issueCsrfToken, resolveCookieSecure };
