const express = require('express');
const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const router = express.Router();
const pool = require('../db');
const dashboardProductsService = require('../services/dashboardProductsService');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { clearCache } = require('../services/pdfService');
const { getDefaultPhenomenonRules, normalizePhenomenonRules } = require('../utils/infographicPhenomena');

const TEMPLATE_DIR = path.join(__dirname, '..', 'templates');
const ALLOWED_EJS = new Set([
  'harian.ejs',
  'mingguan.ejs',
  'aerodrome-warning.ejs',
  'flight-doc.ejs',
  'jadwal-dinas.ejs',
]);

// GET /api/dashboard-products
router.get('/', (req, res) => {
  try {
    const config = dashboardProductsService.getConfig();
    res.json({ status: 'success', data: config });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// GET /api/dashboard-products/katim-forecaster
router.get('/katim-forecaster', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, username, COALESCE(display_name, username) AS name, nip, ttd_path AS ttd
       FROM admin_users
       WHERE team_role = 'KETUA_TIM_FCT'
       LIMIT 1`
    );
    res.json({ status: 'success', data: rows[0] || null });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// GET /api/dashboard-products/ejs-template/:filename
router.get('/ejs-template/:filename', requireAuth, requireRole('admin'), (req, res) => {
  const filename = path.basename(req.params.filename || '');
  if (!ALLOWED_EJS.has(filename)) {
    return res.status(400).json({ status: 'error', message: 'Template EJS tidak diizinkan' });
  }
  const filePath = path.join(TEMPLATE_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ status: 'error', message: 'File template tidak ditemukan' });
  }
  const content = fs.readFileSync(filePath, 'utf-8');
  res.json({ status: 'success', filename, content });
});

// PUT /api/dashboard-products/ejs-template/:filename
router.put('/ejs-template/:filename', requireAuth, requireRole('admin'), async (req, res) => {
  const filename = path.basename(req.params.filename || '');
  if (!ALLOWED_EJS.has(filename)) {
    return res.status(400).json({ status: 'error', message: 'Template EJS tidak diizinkan' });
  }
  const content = typeof req.body?.content === 'string' ? req.body.content : '';
  if (!content.trim()) {
    return res.status(400).json({ status: 'error', message: 'Isi template tidak boleh kosong' });
  }
  const filePath = path.join(TEMPLATE_DIR, filename);
  fs.writeFileSync(filePath, content, 'utf-8');
  clearCache();
  await auditLog(req, 'dashboard.products.ejs.update', { filename });
  res.json({ status: 'success', message: `Template ${filename} berhasil disimpan` });
});

// POST /api/dashboard-products/ejs-preview
router.post('/ejs-preview', requireAuth, requireRole('admin'), (req, res) => {
  try {
    const { content, dummyData = {} } = req.body || {};
    if (typeof content !== 'string' || !content.trim()) {
      return res.status(400).json({ status: 'error', message: 'Konten EJS kosong' });
    }
    const imageUrl = (name) => {
      const file = path.join(TEMPLATE_DIR, name);
      return fs.existsSync(file) ? `data:image/png;base64,${fs.readFileSync(file).toString('base64')}` : '';
    };

    const html = ejs.render(
      content,
      {
        LOGO_URL: imageUrl('bmkg-logo.png'),
        KOP_SURAT_URL: imageUrl('kop-surat.png'),
        CAP_URL: '',
        TTD_URL: '',
        VERIFIKATOR_TTD_URL: '',
        FORECASTER_TTD_URL: '',
        SHIFT_LEADER_TTD_URL: '',
        ...dummyData,
      },
      { views: [TEMPLATE_DIR], filename: path.join(TEMPLATE_DIR, 'preview.ejs') }
    );
    res.json({ status: 'success', html });
  } catch (err) {
    res.status(400).json({ status: 'error', message: `EJS Render Error: ${err.message}` });
  }
});

// POST /api/dashboard-products (admin & superadmin)
// Aturan deteksi gambar fenomena infografis (Harian/Mingguan): aktif, bawaan, dan apakah diubah admin.
router.get('/phenomenon-rules/:formId', requireAuth, requireRole('admin'), (req, res) => {
  const formId = String(req.params.formId || '');
  const defaults = getDefaultPhenomenonRules(formId);
  if (!defaults.length) {
    return res.status(404).json({ status: 'error', error: 'Form ini tidak memakai gambar fenomena' });
  }
  const stored = dashboardProductsService.getConfig().productSettings?.[formId]?.phenomenonRules;
  const custom = normalizePhenomenonRules(stored);
  res.json({ status: 'success', rules: custom || defaults, defaults, custom: Boolean(custom) });
});

router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const body = req.body || {};
    if (body.productSettings && typeof body.productSettings === 'object') {
      Object.entries(body.productSettings).forEach(([formId, setting]) => {
        if (!setting || typeof setting !== 'object' || !('phenomenonRules' in setting)) return;
        if (!getDefaultPhenomenonRules(formId).length || setting.phenomenonRules == null) {
          delete setting.phenomenonRules; // null = kembali ke bawaan
          return;
        }
        setting.phenomenonRules = normalizePhenomenonRules(setting.phenomenonRules) || [];
      });
    }
    const saved = dashboardProductsService.saveConfig({ visibleIds: body.visibleIds, productSettings: body.productSettings });
    await auditLog(req, 'dashboard.products.update', { count: saved.visibleIds.length });
    res.json({ status: 'success', data: saved });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

module.exports = router;
