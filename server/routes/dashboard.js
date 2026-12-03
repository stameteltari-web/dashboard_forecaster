const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const fs = require('fs');
const { getTableForType } = require('../utils/tableHelper');
const path = require('path');

// GET /api/dashboard - replaces GAS getDashboardData()
router.get('/', async (req, res) => {
  try {
    let combinedData = [];

    // 1. Ambil Data Harian
    const { rows: harianRows } = await pool.query(`
      SELECT
        to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
        forecaster,
        status_qc as "statusQC",
        status_sosmed as "statusSosmed",
        previews_json as "previewsJson",
        resume_url as "resumeUrl",
        'Database' as "sheetSource",
        'harian' as type
      FROM database_harian
      WHERE tgl_id IS NOT NULL
      ORDER BY tgl_id DESC
    `);

    // 2. Ambil Data Prospek Mingguan
    const { rows: prospekRows } = await pool.query(`
      SELECT
        to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
        forecaster,
        status_qc as "statusQC",
        status_sosmed as "statusSosmed",
        previews_json as "previewsJson",
        resume_url as "resumeUrl",
        'Database_Prospek' as "sheetSource",
        'mingguan' as type
      FROM database_prospek
      WHERE tgl_id IS NOT NULL
      ORDER BY tgl_id DESC
    `);

    // 3. Ambil Data Bandara
    const { rows: bandaraRows } = await pool.query(`
      SELECT
        to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
        forecaster,
        status_qc as "statusQC",
        status_sosmed as "statusSosmed",
        previews_json as "previewsJson",
        resume_url as "resumeUrl",
        'Database_Bandara' as "sheetSource",
        'bandara' as type
      FROM database_bandara
      WHERE tgl_id IS NOT NULL
      ORDER BY tgl_id DESC
    `);

    // 4. Gabung dan urutkan
    combinedData = [...harianRows, ...prospekRows, ...bandaraRows].sort(
      (a, b) => new Date(b.tglId) - new Date(a.tglId)
    );

    res.json(combinedData);
  } catch (err) {
    console.error('Error fetching dashboard:', err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/dashboard/:type/:tglId
router.delete('/:type/:tglId', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const { type, tglId } = req.params;
    const table = getTableForType(type);
    
    // Try to delete associated files first
    try {
      let pdfFileName = `PERINGATAN_DINI_${tglId}.pdf`;
      if (type === 'mingguan') pdfFileName = `PROSPEK_MINGGUAN_${tglId}.pdf`;
      else if (type === 'bandara') pdfFileName = `BANDARA_${tglId}.pdf`;
      const pdfPath = path.join(__dirname, '..', 'uploads', 'pdfs', pdfFileName);
      if (fs.existsSync(pdfPath)) {
        fs.unlinkSync(pdfPath);
        console.log(`Deleted PDF: ${pdfPath}`);
      }

      const pngPrefix = `img_${tglId}_${type}`;
      const pngDir = path.join(__dirname, '..', 'uploads', 'pngs');
      if (fs.existsSync(pngDir)) {
        const files = fs.readdirSync(pngDir);
        files.forEach(file => {
          if (file.startsWith(pngPrefix)) {
            const fullPngPath = path.join(pngDir, file);
            fs.unlinkSync(fullPngPath);
            console.log(`Deleted PNG: ${fullPngPath}`);
          }
        });
      }
    } catch (fileErr) {
      console.error('Error deleting associated files:', fileErr);
      // Continue deleting from DB even if file deletion fails
    }

    await pool.query(`DELETE FROM ${table} WHERE tgl_id = $1`, [tglId]);
    await auditLog(req, 'history.delete', { type, tglId });
    
    res.json({ message: `History ${type} tanggal ${tglId} berhasil dihapus.` });
  } catch (err) {
    console.error('Error deleting history:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
