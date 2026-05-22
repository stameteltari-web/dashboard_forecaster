const express = require('express');
const router = express.Router();
const displayService = require('../services/displayService');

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
router.post('/settings', (req, res) => {
  try {
    const newConfig = displayService.saveConfig(req.body);
    res.json({ status: 'success', data: newConfig });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

module.exports = router;
