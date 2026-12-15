const router = require('express').Router();
const pool = require('../db');
const { getTableForType } = require('../utils/tableHelper');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { recordActivity, currentQcStatus } = require('../utils/productActivity');
const { requireDate, normalizeStatus, STATUS_QC, handleRouteError } = require('../utils/security');

// POST /api/qc/approve - replaces GAS quickQCPass(tglId)
router.post('/approve', requireAuth, async (req, res) => {
  try {
    const { tglId, type } = req.body;
    if (!tglId) return res.status(400).json({ error: 'tglId required' });
    requireDate(tglId);

    const table = getTableForType(type || 'harian');
    const prevStatus = await currentQcStatus(type || 'harian', tglId);
    const result = await pool.query(
      `UPDATE ${table} SET status_qc = 'QC PASS' WHERE tgl_id = $1 RETURNING id`,
      [tglId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'ID Tanggal tidak ditemukan!' });
    }

    await auditLog(req, 'qc.approve', { tglId, type: type || 'harian' });
    await recordActivity(req, {
      type: type || 'harian', key: tglId, activity: 'qc',
      description: `Status QC: ${prevStatus || '-'} → QC PASS`,
      details: { from: prevStatus, to: 'QC PASS' },
    });
    res.json({ status: 'success', message: 'Sukses mengunci data ' + tglId });
  } catch (err) {
    console.error('Error approving QC:', err);
    handleRouteError(res, err);
  }
});

// POST /api/qc/update - replaces GAS updateQCStatus(tglId, status)
router.post('/update', requireAuth, async (req, res) => {
  try {
    const { tglId, status, type } = req.body;
    requireDate(tglId);
    const nextStatus = normalizeStatus(status, STATUS_QC, 'NEED QC', 'status');
    const table = getTableForType(type || 'harian');
    const prevStatus = await currentQcStatus(type || 'harian', tglId);

    const result = await pool.query(
      `UPDATE ${table} SET status_qc = $1 WHERE tgl_id = $2 RETURNING id`,
      [nextStatus, tglId]
    );

    if (result.rowCount === 0) {
      return res.json({ message: 'Data tidak ditemukan' });
    }

    await auditLog(req, 'qc.update', { tglId, type: type || 'harian', status: nextStatus });
    await recordActivity(req, {
      type: type || 'harian', key: tglId, activity: 'qc',
      description: `Status QC: ${prevStatus || '-'} → ${nextStatus}`,
      details: { from: prevStatus, to: nextStatus },
    });
    res.json({ status: 'success', message: 'Status diperbarui ke ' + nextStatus });
  } catch (err) {
    console.error('Error updating QC:', err);
    handleRouteError(res, err);
  }
});

module.exports = router;
