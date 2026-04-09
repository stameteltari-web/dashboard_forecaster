const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const cookieParser = require('cookie-parser');
const pool = require('./db');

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

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve uploaded files
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
if (!fs.existsSync(path.join(uploadsDir, 'pdfs'))) fs.mkdirSync(path.join(uploadsDir, 'pdfs'));
if (!fs.existsSync(path.join(uploadsDir, 'ttd'))) fs.mkdirSync(path.join(uploadsDir, 'ttd'));
app.use('/uploads', express.static(uploadsDir));

// Serve frontend from public/ directory
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/forecasters', require('./routes/forecasters'));
app.use('/api/daily', require('./routes/daily'));
app.use('/api/weekly', require('./routes/weekly'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/qc', require('./routes/qc'));
app.use('/api/sop', require('./routes/sop'));
app.use('/api/templates', require('./routes/templates'));
app.use('/api/pdf', require('./routes/pdf'));
app.use('/api/sosmed', require('./routes/sosmed'));
app.use('/api/assets', require('./routes/assets'));
app.use('/api/webhook', require('./routes/webhook'));
app.use('/api/webhooks_admin', require('./routes/webhooks_admin'));
app.use('/api/auto-format', require('./routes/auto_format'));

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
  console.error('Server Error:', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

app.listen(PORT, () => {
  console.log(`🚀 Portal Forecaster API running on http://localhost:${PORT}`);
  console.log(`📡 Health check: http://localhost:${PORT}/api/health`);
});
