const cors = require('cors');

/**
 * Halaman yang dibuka dari alamat portal sendiri (mis. http://192.168.1.10:3001 dari HP) selalu
 * diterima; alamat lain harus terdaftar di CORS_ORIGINS.
 * Sec-Fetch-Site diisi browser dan tidak bisa diubah oleh halaman web, tetapi hanya ada di
 * HTTPS/localhost. Untuk HTTP biasa, Origin dibandingkan dengan Host.
 */
function isSameOrigin(req, origin) {
  if (req.get('sec-fetch-site') === 'same-origin') return true;
  try {
    const { protocol, host } = new URL(origin);
    return (protocol === 'http:' || protocol === 'https:') && host === String(req.get('host') || '').toLowerCase();
  } catch {
    return false;
  }
}

function createCors(allowedOrigins) {
  return cors((req, callback) => {
    const origin = req.get('origin');
    if (!origin || allowedOrigins.includes(origin) || isSameOrigin(req, origin)) {
      return callback(null, { origin: true, credentials: true });
    }
    console.warn(`CORS ditolak: ${origin} (Host: ${req.get('host')})`);
    const err = new Error('Alamat ini belum diizinkan mengakses portal. Hubungi admin untuk menambahkannya di CORS_ORIGINS.');
    err.statusCode = 403;
    return callback(err);
  });
}

module.exports = { createCors };
