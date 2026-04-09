const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'portal_forecaster_super_secret_key_2026';

function requireAuth(req, res, next) {
  const token = req.cookies.token;
  
  if (!token) {
    return res.status(401).json({ error: 'Akses ditolak. Token tidak ditemukan.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Akses ditolak. Token tidak valid.' });
  }
}

module.exports = requireAuth;
