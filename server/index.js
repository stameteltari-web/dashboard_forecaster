const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const cookieParser = require('cookie-parser');
const pool = require('./db');
const { createCors } = require('./middleware/corsPolicy');
const { csrfProtection } = require('./middleware/csrfProtection');

if (!process.env.JWT_SECRET) {
  console.error('FATAL: JWT_SECRET must be configured.');
  process.exit(1);
}

// Catch uncaught exceptions to prevent silent crashes
process.on('uncaughtException', (err) => {
  console.error('FATAL: Uncaught Exception:', err);
  // Ideally, log to a file or service here
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('FATAL: Unhandled Rejection at:', promise, 'reason:', reason);
});

const app = express();
const PORT = process.env.PORT || 8000;

// Jumlah reverse proxy di depan Express, agar req.ip (rate limit & audit log) berisi IP pengguna, bukan IP nginx.
// Jangan diisi lebih besar dari jumlah proxy sebenarnya: X-Forwarded-For dari pengguna jadi bisa dipalsukan.
const trustProxyHops = parseInt(process.env.TRUST_PROXY_HOPS || '0', 10);
if (trustProxyHops > 0) app.set('trust proxy', trustProxyHops);

// Rate Limiters
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak request. Coba lagi dalam 15 menit.' }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Terlalu banyak percobaan login. Coba lagi dalam 15 menit.' }
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5,
  message: { error: 'Rate limit AI tercapai. Tunggu 1 menit.' }
});

// Middleware
app.use(helmet());
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3001,http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
app.use(createCors(allowedOrigins));
app.use('/api/pdf', express.json({ limit: '10mb' }));
app.use('/api/flight-doc', express.json({ limit: '25mb' }));
app.use('/api/lewotobi', express.json({ limit: '10mb' }));
app.use('/api/siaran-pers', express.json({ limit: '14mb' })); // sampai 3 gambar base64
app.use('/api/infographics', express.json({ limit: '5mb' })); // slide EJS berisi gambar base64
// Import CSV GTS (TAF/METAR) bisa > 1 MB untuk rentang beberapa minggu
app.use(['/api/taf-db/import-csv', '/api/metar-db/import-csv'], express.json({ limit: '5mb' }));
app.use('/api/prakicu/ch', express.json({ limit: '2mb' })); // curah hujan beberapa bulan sekaligus
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use(csrfProtection);

// Serve uploaded files
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(path.join(uploadsDir, 'pdfs'))) fs.mkdirSync(path.join(uploadsDir, 'pdfs'));
if (!fs.existsSync(path.join(uploadsDir, 'ttd'))) fs.mkdirSync(path.join(uploadsDir, 'ttd'));
if (!fs.existsSync(path.join(uploadsDir, 'atmos_cache'))) fs.mkdirSync(path.join(uploadsDir, 'atmos_cache'));
app.use('/uploads/alarm', (req, res) => res.sendStatus(404)); // bunyi alarm pribadi: hanya lewat /api/alarms/sound/file
app.use('/uploads', express.static(uploadsDir));

// Serve frontend from public/ directory
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));

// API Routes (with rate limiters)
app.use('/api', generalLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/ai', aiLimiter);
app.use('/api/taf-verification/ai-summary', aiLimiter);
app.use('/api/prakicu/baca-gambar', aiLimiter);
app.use(require('./utils/realtimeEvents').realtimeMiddleware);

app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/realtime', require('./routes/realtime'));
app.use('/api/alarms', require('./routes/alarms'));
app.use('/api/forecasters', require('./routes/forecasters'));
app.use('/api/daily', require('./routes/daily'));
app.use('/api/weekly', require('./routes/weekly'));
app.use('/api/bandara', require('./routes/bandara'));
app.use('/api/aerodrome', require('./routes/aerodrome'));
app.use('/api/flight-doc', require('./routes/flightDoc'));
app.use('/api/lewotobi', require('./routes/lewotobi'));
app.use('/api/siaran-pers', require('./routes/siaranPers'));
app.use('/api/geo', require('./routes/geo'));
app.use('/api/nowcasting', require('./routes/nowcasting'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/qc', require('./routes/qc'));
app.use('/api/sop', require('./routes/sop'));
app.use('/api/templates', require('./routes/templates'));
app.use('/api/infographics', require('./routes/infographics'));
app.use('/api/pdf', require('./routes/pdf'));
app.use('/api/sosmed', require('./routes/sosmed'));
app.use('/api/assets', require('./routes/assets'));
app.use('/api/webhook', require('./routes/webhook'));
app.use('/api/webhooks_admin', require('./routes/webhooks_admin'));
app.use('/api/auto-format', require('./routes/auto_format'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/logbook', require('./routes/logbook'));
app.use('/api/quicklinks', require('./routes/quicklinks'));
app.use('/api/ticker', require('./routes/ticker'));
app.use('/api/display', require('./routes/display'));
app.use('/api/dashboard-products', require('./routes/dashboardProducts'));
app.use('/api/profile', require('./routes/profile'));
app.use('/api/schedules', require('./routes/schedules'));
app.use('/api/shift-swaps', require('./routes/shiftSwaps'));
app.use('/api/taf-db', require('./routes/tafDatabase'));
app.use('/api/metar-db', require('./routes/metarDatabase'));
app.use('/api/taf-verification', require('./routes/tafVerification'));
app.use('/api/taf-validator', require('./routes/tafValidator'));
app.use('/api/metar-validator', require('./routes/metarValidator'));
app.use('/api/met-report', require('./routes/metReport'));
app.use('/api/bmkgsatu', require('./routes/bmkgsatu'));
app.use('/api/me45', require('./routes/me45'));
app.use('/api/metar-doc', require('./routes/metarDoc'));
app.use('/api/wxrev', require('./routes/wxrev'));
app.use('/api/prakicu', require('./routes/prakicu'));
app.use('/api/climat', require('./routes/climat'));
app.use('/api/database-webhooks-admin', require('./routes/databaseWebhooksAdmin'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Catch-all: serve index.html for non-API routes
app.get('*', (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

// Error handler
app.use((err, req, res, next) => {
  if (err.statusCode === 403) return res.status(403).json({ status: 'error', error: err.message });
  console.error('Server Error:', err);
  res.status(500).json({
    status: 'error',
    error: process.env.NODE_ENV === 'production' ? 'Internal Server Error' : (err.message || 'Internal Server Error')
  });
});

const { startMetarScheduler } = require('./services/metarSyncService');

app.listen(PORT, () => {
  console.log(`🚀 Portal Forecaster API running on http://localhost:${PORT}`);
  console.log(`📡 Health check: http://localhost:${PORT}/api/health`);
  startMetarScheduler();
});
