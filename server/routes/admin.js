const router = require('express').Router();
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const { handleRouteError } = require('../utils/security');
const { getAdminSummary } = require('../services/adminSummaryService');
const { listAuditLogs } = require('../services/auditLogService');

router.use(requireAuth, requireRole('admin'));

// GET /api/admin/summary — Ringkasan Admin (hanya baca)
router.get('/summary', async (req, res) => {
  try {
    res.json({ status: 'success', ...(await getAdminSummary()) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat ringkasan admin');
  }
});

// GET /api/admin/audit-logs?q=&group=&from=&to=&page=&pageSize= (hanya baca)
router.get('/audit-logs', async (req, res) => {
  try {
    res.json({ status: 'success', ...(await listAuditLogs(req.query)) });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat audit log');
  }
});

module.exports = router;
