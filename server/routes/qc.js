const router = require('express').Router();
const pool = require('../db');
const { getTableForType } = require('../utils/tableHelper');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { recordActivity, currentQcStatus } = require('../utils/productActivity');
const { requireDate, normalizeStatus, STATUS_QC, handleRouteError } = require('../utils/security');

/** Siaran Pers boleh beberapa per tanggal, jadi kuncinya recordId; produk lain memakai tglId. */
function qcTarget(body) {
  if (body.type !== 'siaran-pers') return { keyCol: 'tgl_id', key: body.tglId };
  if (!/^\d{1,9}$/.test(String(body.recordId ?? ''))) {
    const err = new Error('recordId siaran pers tidak valid');
    err.statusCode = 400;
    throw err;
  }
  return { keyCol: 'id', key: Number(body.recordId) };
}

// POST /api/qc/approve - replaces GAS quickQCPass(tglId)
router.post('/approve', requireAuth, async (req, res) => {
  try {
    const { tglId, type } = req.body;
    if (!tglId) return res.status(400).json({ error: 'tglId required' });
    requireDate(tglId);

    const table = getTableForType(type || 'harian');
    const { keyCol, key } = qcTarget(req.body);
    const prevStatus = await currentQcStatus(type || 'harian', key, keyCol);
    const result = await pool.query(
      `UPDATE ${table} SET status_qc = 'QC PASS' WHERE ${keyCol} = $1 RETURNING id`,
      [key]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'ID Tanggal tidak ditemukan!' });
    }

    await auditLog(req, 'qc.approve', { tglId, type: type || 'harian', ...(keyCol === 'id' ? { id: key } : {}) });
    await recordActivity(req, {
      type: type || 'harian', key, activity: 'qc',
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
    const { keyCol, key } = qcTarget(req.body);
    const prevStatus = await currentQcStatus(type || 'harian', key, keyCol);

    const result = await pool.query(
      `UPDATE ${table} SET status_qc = $1 WHERE ${keyCol} = $2 RETURNING id`,
      [nextStatus, key]
    );

    if (result.rowCount === 0) {
      return res.json({ message: 'Data tidak ditemukan' });
    }

    await auditLog(req, 'qc.update', { tglId, type: type || 'harian', status: nextStatus, ...(keyCol === 'id' ? { id: key } : {}) });
    await recordActivity(req, {
      type: type || 'harian', key, activity: 'qc',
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
