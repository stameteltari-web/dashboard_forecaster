const express = require('express');
const router = express.Router();
const displayService = require('../services/displayService');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');

// GET active config
router.get('/settings', (req, res) => {
  try {
    const config = displayService.getConfig();
    res.json({ status: 'success', data: config });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// POST to update config
router.post('/settings', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const newConfig = displayService.saveConfig(req.body);
    await auditLog(req, 'display.settings.update');
    res.json({ status: 'success', data: newConfig });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

module.exports = router;
