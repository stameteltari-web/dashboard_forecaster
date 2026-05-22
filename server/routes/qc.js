const router = require('express').Router();
const pool = require('../db');
const { getTableForType } = require('../utils/tableHelper');

// POST /api/qc/approve - replaces GAS quickQCPass(tglId)
router.post('/approve', async (req, res) => {
  try {
    const { tglId, type } = req.body;
    if (!tglId) return res.status(400).json({ error: 'tglId required' });

    const table = getTableForType(type || 'harian');
    const result = await pool.query(
      `UPDATE ${table} SET status_qc = 'QC PASS' WHERE tgl_id = $1 RETURNING id`,
      [tglId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'ID Tanggal tidak ditemukan!' });
    }

    res.json({ message: 'Sukses mengunci data ' + tglId });
  } catch (err) {
    console.error('Error approving QC:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/qc/update - replaces GAS updateQCStatus(tglId, status)
router.post('/update', async (req, res) => {
  try {
    const { tglId, status, type } = req.body;
    const table = getTableForType(type || 'harian');

    const result = await pool.query(
      `UPDATE ${table} SET status_qc = $1 WHERE tgl_id = $2 RETURNING id`,
      [status, tglId]
    );

    if (result.rowCount === 0) {
      return res.json({ message: 'Data tidak ditemukan' });
    }

    res.json({ message: 'Status diperbarui ke ' + status });
  } catch (err) {
    console.error('Error updating QC:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
