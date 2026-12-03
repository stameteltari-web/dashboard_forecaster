const express = require('express');
const router = express.Router();
const dashboardProductsService = require('../services/dashboardProductsService');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');

// GET /api/dashboard-products
router.get('/', (req, res) => {
  try {
    const config = dashboardProductsService.getConfig();
    res.json({ status: 'success', data: config });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// POST /api/dashboard-products (admin & superadmin)
router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const saved = dashboardProductsService.saveConfig(req.body);
    await auditLog(req, 'dashboard.products.update', { count: saved.visibleIds.length });
    res.json({ status: 'success', data: saved });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

module.exports = router;
