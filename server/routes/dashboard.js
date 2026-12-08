const router = require('express').Router();
const pool = require('../db');
const ejs = require('ejs');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { getTableForType } = require('../utils/tableHelper');
const { enrichInfographicData } = require('../utils/infographicDataEnricher');
const fs = require('fs');
const path = require('path');

let cachedLogoDataUri = null;
function getBmkgLogoDataUri() {
  if (cachedLogoDataUri !== null) return cachedLogoDataUri;
  const logoPath = path.join(__dirname, '..', 'templates', 'bmkg-logo.png');
  if (fs.existsSync(logoPath)) {
    cachedLogoDataUri = `data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`;
  } else {
    cachedLogoDataUri = '';
  }
  return cachedLogoDataUri;
}

// GET /api/dashboard - Unified Archive across all 5 operational products
router.get('/', async (req, res) => {
  try {
    const [harianRes, prospekRes, bandaraRes, aeroRes, flightRes, nowcastRes, infoRes] = await Promise.all([
      pool.query(`
        SELECT
          to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
          to_char(tgl_id, 'YYYY-MM-DD') as "sortTime",
          forecaster,
          status_qc as "statusQC",
          status_sosmed as "statusSosmed",
          previews_json as "previewsJson",
          resume_url as "resumeUrl",
          pdf_file_path as "pdfFilePath",
          'Database' as "sheetSource",
          'harian' as type,
          'Harian (3 Hari)' as "subType"
        FROM database_harian
        WHERE tgl_id IS NOT NULL
        ORDER BY tgl_id DESC
      `),
      pool.query(`
        SELECT
          to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
          to_char(tgl_id, 'YYYY-MM-DD') as "sortTime",
          forecaster,
          status_qc as "statusQC",
          status_sosmed as "statusSosmed",
          previews_json as "previewsJson",
          resume_url as "resumeUrl",
          pdf_file_path as "pdfFilePath",
          'Database_Prospek' as "sheetSource",
          'mingguan' as type,
          'Prospek Mingguan' as "subType"
        FROM database_prospek
        WHERE tgl_id IS NOT NULL
        ORDER BY tgl_id DESC
      `),
      pool.query(`
        SELECT
          to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
          to_char(tgl_id, 'YYYY-MM-DD') as "sortTime",
          forecaster,
          status_qc as "statusQC",
          status_sosmed as "statusSosmed",
          previews_json as "previewsJson",
          resume_url as "resumeUrl",
          pdf_file_path as "pdfFilePath",
          'Database_Bandara' as "sheetSource",
          'bandara' as type,
          'Bandara (H+1)' as "subType"
        FROM database_bandara
        WHERE tgl_id IS NOT NULL
        ORDER BY tgl_id DESC
      `),
      pool.query(`
        SELECT
          id as "recordId",
          to_char(tgl_utc, 'YYYY-MM-DD') as "tglId",
          created_at as "sortTime",
          forecaster,
          verifikator,
          warning_type as "warningType",
          action_type as "actionType",
          seq_no as "seqNo",
          status as "lifecycleStatus",
          icao_message as summary,
          pdf_file_path as "pdfFilePath",
          'database_aerodrome_warnings' as "sheetSource",
          'aerodrome' as type
        FROM database_aerodrome_warnings
        ORDER BY created_at DESC, id DESC
        LIMIT 200
      `),
      pool.query(`
        SELECT
          id as "recordId",
          doc_key as "docKey",
          to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
          updated_at as "sortTime",
          forecaster,
          shift_leader as verifikator,
          jam_utc as "jamUtc",
          flight_number as "flightNumber",
          route_from as "routeFrom",
          pdf_file_path as "pdfFilePath",
          'database_flight_doc' as "sheetSource",
          'flight' as type
        FROM database_flight_doc
        ORDER BY tgl_id DESC, jam_utc DESC
        LIMIT 200
      `),
      pool.query(`
        SELECT
          id as "recordId",
          product_mode as "productMode",
          wilayah,
          to_char(tgl_id, 'YYYY-MM-DD') as "tglId",
          created_at as "sortTime",
          jam_buat as "jamBuat",
          jam_berlaku as "jamBerlaku",
          jam_berakhir as "jamBerakhir",
          zona_waktu as "zonaWaktu",
          fenomena,
          forecaster,
          verifikator,
          status_qc as "statusQC",
          status_sosmed as "statusSosmed",
          'database_nowcasting' as "sheetSource",
          'nowcasting' as type
        FROM database_nowcasting
        ORDER BY created_at DESC, id DESC
        LIMIT 200
      `),
      pool.query(`
        SELECT form_id, COUNT(*)::int AS active_count
        FROM infographic_templates
        WHERE is_active = TRUE
        GROUP BY form_id
      `),
    ]);

    const infoCountMap = new Map(infoRes.rows.map((r) => [r.form_id, r.active_count]));

    const normalizeHmb = (r) => ({
      id: `${r.type}_${r.tglId}`,
      recordId: r.tglId,
      type: r.type,
      subType: r.subType,
      tglId: r.tglId,
      sortTime: r.sortTime,
      forecaster: r.forecaster || '-',
      verifikator: '',
      summary: r.type === 'harian' ? 'Peringatan Dini 3 Hari' : r.type === 'mingguan' ? 'Prospek Cuaca 7 Hari' : 'Prakiraan Cuaca Bandara El Tari',
      statusQC: r.statusQC || 'NEED QC',
      statusSosmed: r.statusSosmed || 'Belum Terkirim',
      lifecycleStatus: r.statusQC || 'NEED QC',
      previewsJson: r.previewsJson,
      resumeUrl: r.resumeUrl,
      pdfUrl: r.pdfFilePath || null,
      hasInfographic: (infoCountMap.get(r.type) || 0) > 0,
      sheetSource: r.sheetSource,
    });

    const aeroNormalized = aeroRes.rows.map((r) => ({
      id: `aerodrome_${r.recordId}`,
      recordId: r.recordId,
      type: 'aerodrome',
      subType: `${r.warningType === 'WS_WRNG' ? 'WS WRNG' : 'AD WRNG'} #${r.seqNo}${r.actionType === 'CANCEL' ? ' (CNL)' : ''}`,
      tglId: r.tglId,
      sortTime: r.sortTime,
      forecaster: r.forecaster || '-',
      verifikator: r.verifikator || '',
      summary: r.summary || '',
      statusQC: 'QC PASS',
      statusSosmed: '-',
      lifecycleStatus: r.lifecycleStatus || 'ACTIVE',
      pdfUrl: r.pdfFilePath ? `/api/aerodrome/${r.recordId}/pdf` : null,
      hasInfographic: (infoCountMap.get('aerodrome') || 0) > 0,
      sheetSource: r.sheetSource,
    }));

    const flightNormalized = flightRes.rows.map((r) => ({
      id: `flight_${r.recordId}`,
      recordId: r.recordId,
      docKey: r.docKey,
      jamUtc: r.jamUtc,
      type: 'flight',
      subType: `Flight ${r.jamUtc} UTC`,
      tglId: r.tglId,
      sortTime: r.sortTime,
      forecaster: r.forecaster || '-',
      verifikator: r.verifikator || '',
      summary: [r.routeFrom, r.flightNumber].filter(Boolean).join(' • '),
      statusQC: 'QC PASS',
      statusSosmed: '-',
      lifecycleStatus: r.pdfFilePath ? 'PDF SIAP' : 'TERSIMPAN',
      pdfUrl: r.pdfFilePath || null,
      hasInfographic: (infoCountMap.get('flight') || 0) > 0,
      sheetSource: r.sheetSource,
    }));

    const nowcastNormalized = nowcastRes.rows.map((r) => ({
      id: `nowcasting_${r.recordId}`,
      recordId: r.recordId,
      type: 'nowcasting',
      subType: `Nowcasting${r.productMode === 'UPDATE' ? ' (UPD)' : ''}`,
      tglId: r.tglId,
      sortTime: r.sortTime,
      forecaster: r.forecaster || '-',
      verifikator: r.verifikator || '',
      summary: `${r.fenomena} (${r.jamBerlaku}-${r.jamBerakhir} ${r.zonaWaktu}) • ${r.wilayah}`,
      statusQC: r.statusQC || 'NEED QC',
      statusSosmed: r.statusSosmed || 'Belum Terkirim',
      lifecycleStatus: r.statusQC || 'TERSIMPAN',
      pdfUrl: null,
      hasInfographic: true,
      sheetSource: r.sheetSource,
    }));

    const combinedData = [
      ...harianRes.rows.map(normalizeHmb),
      ...prospekRes.rows.map(normalizeHmb),
      ...bandaraRes.rows.map(normalizeHmb),
      ...aeroNormalized,
      ...flightNormalized,
      ...nowcastNormalized,
    ].sort((a, b) => new Date(b.sortTime || b.tglId) - new Date(a.sortTime || a.tglId));

    res.json(combinedData);
  } catch (err) {
    console.error('Error fetching dashboard:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/dashboard/render-infographic - Render active EJS infographic slides for any archive row
router.post('/render-infographic', requireAuth, async (req, res) => {
  try {
    const { type, recordId, tglId } = req.body || {};
    const table = getTableForType(type);

    const { rows: slides } = await pool.query(
      `SELECT id, slide_name, ejs_content
       FROM infographic_templates
       WHERE form_id = $1 AND is_active = TRUE
       ORDER BY slide_order ASC, id ASC`,
      [type]
    );

    if (slides.length === 0) {
      return res.status(404).json({
        status: 'error',
        error: `Belum ada slide Infografis EJS aktif untuk produk "${type}". Atur di Admin > Produk Dashboard.`,
      });
    }

    let rowData = null;
    if (type === 'aerodrome' || type === 'flight' || type === 'nowcasting') {
      const { rows } = await pool.query(`SELECT * FROM ${table} WHERE id = $1 LIMIT 1`, [recordId]);
      rowData = rows[0] || null;
    } else {
      const { rows } = await pool.query(`SELECT * FROM ${table} WHERE DATE(tgl_id) = $1 LIMIT 1`, [tglId || recordId]);
      rowData = rows[0] || null;
    }

    if (!rowData) {
      return res.status(404).json({ status: 'error', error: 'Data arsip tidak ditemukan.' });
    }

    const enriched = enrichInfographicData(type, rowData);
    const logoUrl = getBmkgLogoDataUri();

    const rendered = slides.map((slide) => {
      const html = ejs.render(slide.ejs_content, {
        ...enriched,
        LOGO_URL: logoUrl,
      });
      return {
        id: slide.id,
        slideName: slide.slide_name,
        html,
      };
    });

    res.json({ status: 'success', slides: rendered });
  } catch (err) {
    console.error('Error rendering archive infographic:', err);
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// DELETE /api/dashboard/:type/:idOrTgl
router.delete('/:type/:tglId', requireAuth, requireRole('superadmin'), async (req, res) => {
  try {
    const { type, tglId } = req.params;
    const table = getTableForType(type);

    if (type === 'aerodrome' || type === 'flight') {
      const { rows } = await pool.query(`SELECT pdf_file_path FROM ${table} WHERE id = $1`, [tglId]);
      if (rows[0]?.pdf_file_path) {
        const cleanRel = rows[0].pdf_file_path.replace(/^\/+/, '');
        const fullPath = path.join(__dirname, '..', cleanRel);
        if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
      }
      await pool.query(`DELETE FROM ${table} WHERE id = $1`, [tglId]);
    } else {
      try {
        let pdfFileName = `PERINGATAN_DINI_${tglId}.pdf`;
        if (type === 'mingguan') pdfFileName = `PROSPEK_MINGGUAN_${tglId}.pdf`;
        else if (type === 'bandara') pdfFileName = `BANDARA_${tglId}.pdf`;
        const pdfPath = path.join(__dirname, '..', 'uploads', 'pdfs', pdfFileName);
        if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);

        const pngPrefix = `img_${tglId}_${type}`;
        const pngDir = path.join(__dirname, '..', 'uploads', 'pngs');
        if (fs.existsSync(pngDir)) {
          fs.readdirSync(pngDir).forEach((file) => {
            if (file.startsWith(pngPrefix)) fs.unlinkSync(path.join(pngDir, file));
          });
        }
      } catch (fileErr) {
        console.error('Error deleting associated files:', fileErr);
      }
      await pool.query(`DELETE FROM ${table} WHERE tgl_id = $1`, [tglId]);
    }

    await auditLog(req, 'history.delete', { type, tglId });
    res.json({ message: `History ${type} (${tglId}) berhasil dihapus.` });
  } catch (err) {
    console.error('Error deleting history:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
