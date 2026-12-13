const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { syncMetarFromN8n } = require('../services/metarSyncService');
const { syncTafFromN8n } = require('../services/tafSyncService');

// GET /api/database-webhooks-admin
router.get('/', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM database_webhook_settings WHERE id = 1');
    const settings = rows[0] || {
      n8n_metar_webhook_url: process.env.N8N_METAR_WEBHOOK_URL || 'https://n8n.projecteltari.shop/webhook/gtsmetar',
      n8n_taf_webhook_url: process.env.N8N_TAF_WEBHOOK_URL || '',
      n8n_secret_key: '',
      metar_auto_sync_enabled: true,
      metar_sync_minute_offset: parseInt(process.env.METAR_SYNC_MINUTE_OFFSET || '2', 10),
      taf_schedule_auto_assign_enabled: false,
    };

    res.json({
      settings,
      hasEnvSecret: Boolean(process.env.N8N_SECRET_KEY),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/database-webhooks-admin
router.put('/', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const {
      n8n_metar_webhook_url,
      n8n_taf_webhook_url,
      n8n_secret_key,
      metar_auto_sync_enabled,
      metar_sync_minute_offset,
      taf_schedule_auto_assign_enabled,
    } = req.body;

    const url = String(n8n_metar_webhook_url || '').trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      return res.status(400).json({ error: 'URL Webhook METAR n8n wajib berupa URL http/https yang valid.' });
    }

    const tafUrl = String(n8n_taf_webhook_url || '').trim();
    if (tafUrl && !/^https?:\/\//i.test(tafUrl)) {
      return res.status(400).json({ error: 'URL Webhook TAF n8n harus berupa URL http/https yang valid.' });
    }

    const offset = Math.max(0, Math.min(55, parseInt(metar_sync_minute_offset ?? 2, 10) || 0));
    const actor = req.user?.display_name || req.user?.username || 'admin';

    const { rows } = await pool.query(
      `INSERT INTO database_webhook_settings (
         id, n8n_metar_webhook_url, n8n_taf_webhook_url, n8n_secret_key, metar_auto_sync_enabled,
         metar_sync_minute_offset, taf_schedule_auto_assign_enabled, updated_by, updated_at
       ) VALUES (1, $1, $2, $3, $4, $5, $6, $7, NOW())
       ON CONFLICT (id) DO UPDATE SET
         n8n_metar_webhook_url = EXCLUDED.n8n_metar_webhook_url,
         n8n_taf_webhook_url = EXCLUDED.n8n_taf_webhook_url,
         n8n_secret_key = EXCLUDED.n8n_secret_key,
         metar_auto_sync_enabled = EXCLUDED.metar_auto_sync_enabled,
         metar_sync_minute_offset = EXCLUDED.metar_sync_minute_offset,
         taf_schedule_auto_assign_enabled = EXCLUDED.taf_schedule_auto_assign_enabled,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING *`,
      [
        url,
        tafUrl,
        String(n8n_secret_key || '').trim(),
        Boolean(metar_auto_sync_enabled),
        offset,
        Boolean(taf_schedule_auto_assign_enabled),
        actor,
      ]
    );

    await auditLog(req, 'database_webhooks.update', { url, metar_auto_sync_enabled, offset });
    res.json({ status: 'OK', settings: rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/database-webhooks-admin/test-metar
router.post('/test-metar', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const actor = req.user?.display_name || req.user?.username || 'admin';
    const result = await syncMetarFromN8n({ triggerType: 'MANUAL', triggeredBy: `admin-test:${actor}` });
    res.json({ status: 'OK', ...result });
  } catch (err) {
    res.status(500).json({ error: `Gagal test webhook METAR: ${err.message}` });
  }
});

// POST /api/database-webhooks-admin/test-taf
router.post('/test-taf', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const result = await syncTafFromN8n();
    res.json({ status: 'OK', ...result });
  } catch (err) {
    res.status(500).json({ error: `Gagal test webhook TAF: ${err.message}` });
  }
});

module.exports = router;
