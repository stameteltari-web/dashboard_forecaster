const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { recordActivity } = require('../utils/productActivity');
const { requireDate, handleRouteError } = require('../utils/security');
const { generateAerodromeWarningPDF } = require('../services/pdfService');
const dashboardProductsService = require('../services/dashboardProductsService');
const { sendBulletin, respondGtsError, httpError } = require('../services/gtsService');

const WARNING_TYPES = new Set(['AD_WRNG', 'WS_WRNG']);
const ACTION_TYPES = new Set(['ISSUE', 'CANCEL']);
const STATUS_TYPES = new Set(['ACTIVE', 'CANCELLED', 'ENDED']);

function pad2(n) {
  return String(n).padStart(2, '0');
}

function mapRow(r) {
  return {
    id: r.id,
    warningType: r.warning_type,
    actionType: r.action_type,
    stationIcao: r.station_icao,
    tglUtc: r.tgl_utc_str,
    seqNo: r.seq_no,
    validFrom: r.valid_from,
    validTo: r.valid_to,
    status: r.status,
    cancelledTargetId: r.cancelled_target_id,
    cancelledSeqNo: r.cancelled_seq_no,
    cancelledValidText: r.cancelled_valid_text || '',
    phenomenaJson: r.phenomena_json || {},
    icaoMessage: r.icao_message,
    narrativeText: r.narrative_text || '',
    remarkTrend: r.remark_trend || '',
    verifikator: r.verifikator || '',
    verifikatorNip: r.verifikator_nip || '',
    pdfFilePath: r.pdf_file_path || '',
    disseminationJson: r.dissemination_json || {},
    operationalHoursOk: r.operational_hours_ok,
    operationalNote: r.operational_note || '',
    forecaster: r.forecaster || '',
    nip: r.nip || '',
    endedAt: r.ended_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// GET /api/aerodrome/default-verifikator
router.get('/default-verifikator', requireAuth, async (req, res) => {
  try {
    const cfg = dashboardProductsService.getConfig();
    const aeroCfg = cfg?.productSettings?.aerodrome || {};

    let userRow = null;
    if (aeroCfg.verifikatorMode === 'custom' && aeroCfg.verifikatorUsername) {
      const { rows } = await pool.query(
        `SELECT id, username, COALESCE(display_name, username) AS name, nip, ttd_path AS ttd
         FROM admin_users WHERE username = $1 LIMIT 1`,
        [aeroCfg.verifikatorUsername]
      );
      userRow = rows[0] || null;
    }

    if (!userRow) {
      const { rows } = await pool.query(
        `SELECT id, username, COALESCE(display_name, username) AS name, nip, ttd_path AS ttd
         FROM admin_users WHERE team_role = 'KETUA_TIM_FCT' LIMIT 1`
      );
      userRow = rows[0] || null;
    }

    res.json({ status: 'success', data: userRow });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/aerodrome/list?tglUtc=YYYY-MM-DD&type=AD_WRNG|WS_WRNG&status=ACTIVE
router.get('/list', async (req, res) => {
  try {
    const { tglUtc, type, status } = req.query;
    const conditions = [];
    const params = [];

    if (tglUtc) {
      requireDate(tglUtc, 'tglUtc');
      params.push(tglUtc);
      conditions.push(`tgl_utc = $${params.length}`);
    }
    if (type && WARNING_TYPES.has(type)) {
      params.push(type);
      conditions.push(`warning_type = $${params.length}`);
    }
    if (status && STATUS_TYPES.has(status)) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT *, to_char(tgl_utc, 'YYYY-MM-DD') as tgl_utc_str
       FROM database_aerodrome_warnings
       ${whereClause}
       ORDER BY created_at DESC, id DESC
       LIMIT 100`,
      params
    );

    // Pengiriman GTS terakhir tiap peringatan, dari audit log.
    const { rows: sends } = rows.length ? await pool.query(
      `SELECT DISTINCT ON (details->>'id') details->>'id' AS id, details->>'status' AS status, created_at
         FROM audit_logs WHERE action = 'aerodrome.gts_send' AND details->>'id' = ANY($1)
        ORDER BY details->>'id', created_at DESC`,
      [rows.map((r) => String(r.id))]
    ) : { rows: [] };
    const gts = Object.fromEntries(sends.map((s) => [s.id, { status: s.status, at: s.created_at }]));

    res.json({ status: 'success', items: rows.map((r) => ({ ...mapRow(r), gts: gts[r.id] || null })) });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/aerodrome/next-seq?tglUtc=YYYY-MM-DD&type=AD_WRNG|WS_WRNG
router.get('/next-seq', async (req, res) => {
  try {
    const { tglUtc, type } = req.query;
    requireDate(tglUtc, 'tglUtc');
    const warningType = WARNING_TYPES.has(type) ? type : 'AD_WRNG';

    const { rows } = await pool.query(
      `SELECT COALESCE(MAX(seq_no), 0) AS max_seq
       FROM database_aerodrome_warnings
       WHERE tgl_utc = $1 AND warning_type = $2`,
      [tglUtc, warningType]
    );

    const nextSeq = (parseInt(rows[0]?.max_seq || 0, 10) || 0) + 1;
    res.json({ status: 'success', nextSeq });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/aerodrome/save
router.post('/save', requireAuth, async (req, res) => {
  const client = await pool.connect();
  try {
    const p = req.body || {};
    const warningType = WARNING_TYPES.has(p.warningType) ? p.warningType : 'AD_WRNG';
    const actionType = ACTION_TYPES.has(p.actionType) ? p.actionType : 'ISSUE';
    requireDate(p.tglUtc, 'tglUtc');

    const seqNo = parseInt(p.seqNo, 10);
    if (!Number.isInteger(seqNo) || seqNo < 1) {
      const err = new Error('Nomor urut (seqNo) harus bilangan bulat >= 1');
      err.statusCode = 400;
      throw err;
    }

    if (!p.validFrom || !p.validTo) {
      const err = new Error('Waktu berlaku (validFrom & validTo) wajib diisi');
      err.statusCode = 400;
      throw err;
    }

    const icaoMessage = String(p.icaoMessage || '').trim();
    if (!icaoMessage) {
      const err = new Error('Pesan sandi ICAO wajib diisi');
      err.statusCode = 400;
      throw err;
    }

    await client.query('BEGIN');

    const initialStatus = actionType === 'CANCEL' ? 'ENDED' : 'ACTIVE';
    const stationIcao = String(p.stationIcao || 'WATT').toUpperCase().slice(0, 8);

    let savedRow;
    if (p.id) {
      const { rows } = await client.query(
        `UPDATE database_aerodrome_warnings SET
          warning_type = $1,
          action_type = $2,
          station_icao = $3,
          tgl_utc = $4,
          seq_no = $5,
          valid_from = $6,
          valid_to = $7,
          phenomena_json = $8,
          icao_message = $9,
          narrative_text = $10,
          remark_trend = $11,
          verifikator = $12,
          verifikator_nip = $13,
          dissemination_json = $14,
          operational_hours_ok = $15,
          operational_note = $16,
          forecaster = $17,
          nip = $18,
          updated_at = NOW()
        WHERE id = $19
        RETURNING *, to_char(tgl_utc, 'YYYY-MM-DD') as tgl_utc_str`,
        [
          warningType,
          actionType,
          stationIcao,
          p.tglUtc,
          seqNo,
          p.validFrom,
          p.validTo,
          JSON.stringify(p.phenomenaJson || {}),
          icaoMessage,
          String(p.narrativeText || ''),
          String(p.remarkTrend || ''),
          String(p.verifikator || ''),
          String(p.verifikatorNip || ''),
          JSON.stringify(p.disseminationJson || {}),
          p.operationalHoursOk !== false,
          String(p.operationalNote || ''),
          String(p.forecaster || ''),
          String(p.nip || ''),
          p.id,
        ]
      );
      if (rows.length === 0) {
        const err = new Error('Data peringatan tidak ditemukan');
        err.statusCode = 404;
        throw err;
      }
      savedRow = rows[0];
    } else {
      const { rows } = await client.query(
        `INSERT INTO database_aerodrome_warnings (
          warning_type, action_type, station_icao, tgl_utc, seq_no,
          valid_from, valid_to, status, cancelled_target_id, cancelled_seq_no,
          cancelled_valid_text, phenomena_json, icao_message, narrative_text, remark_trend,
          verifikator, verifikator_nip, dissemination_json,
          operational_hours_ok, operational_note, forecaster, nip, ended_at
        ) VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15,
          $16, $17, $18,
          $19, $20, $21, $22, $23
        )
        RETURNING *, to_char(tgl_utc, 'YYYY-MM-DD') as tgl_utc_str`,
        [
          warningType,
          actionType,
          stationIcao,
          p.tglUtc,
          seqNo,
          p.validFrom,
          p.validTo,
          initialStatus,
          p.cancelledTargetId || null,
          p.cancelledSeqNo || null,
          String(p.cancelledValidText || ''),
          JSON.stringify(p.phenomenaJson || {}),
          icaoMessage,
          String(p.narrativeText || ''),
          String(p.remarkTrend || ''),
          String(p.verifikator || ''),
          String(p.verifikatorNip || ''),
          JSON.stringify(p.disseminationJson || {}),
          p.operationalHoursOk !== false,
          String(p.operationalNote || ''),
          String(p.forecaster || ''),
          String(p.nip || ''),
          actionType === 'CANCEL' ? new Date().toISOString() : null,
        ]
      );
      savedRow = rows[0];

      if (actionType === 'CANCEL' && p.cancelledTargetId) {
        await client.query(
          `UPDATE database_aerodrome_warnings
           SET status = 'CANCELLED', ended_at = NOW(), updated_at = NOW()
           WHERE id = $1`,
          [p.cancelledTargetId]
        );
      }
    }

    await client.query('COMMIT');
    await auditLog(req, 'aerodrome.save', {
      id: savedRow.id,
      warningType,
      actionType,
      seqNo,
      tglUtc: p.tglUtc,
    });
    await recordActivity(req, {
      type: 'aerodrome',
      row: savedRow,
      activity: p.id ? 'update' : 'create',
      description: p.id
        ? 'Isi peringatan diperbarui'
        : `${actionType === 'CANCEL' ? 'Pembatalan (CNL)' : 'Peringatan'} #${seqNo} diterbitkan`,
      details: { warningType, actionType, seqNo },
    });
    if (!p.id && actionType === 'CANCEL' && p.cancelledTargetId) {
      await recordActivity(req, {
        type: 'aerodrome', key: p.cancelledTargetId, activity: 'lifecycle',
        description: `Dibatalkan oleh CNL #${seqNo}`,
        details: { to: 'CANCELLED', cancelId: savedRow.id },
      });
    }

    res.json({
      status: 'success',
      message: actionType === 'CANCEL'
        ? `Pembatalan (CNL) ${warningType === 'AD_WRNG' ? 'Aerodrome Warning' : 'Wind Shear Warning'} #${seqNo} tersimpan`
        : `${warningType === 'AD_WRNG' ? 'Aerodrome Warning' : 'Wind Shear Warning'} #${seqNo} tersimpan`,
      item: mapRow(savedRow),
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    handleRouteError(res, err);
  } finally {
    client.release();
  }
});

// Membuat file PDF warning dari baris DB, menyimpan path ke kolom pdf_file_path.
// Dipakai generate-pdf dan download (bila file hilang, mis. folder uploads tidak ikut dipindah).
async function buildAerodromePdf(row) {
  const id = row.id;
  const fromDt = new Date(row.valid_from);
  const toDt = new Date(row.valid_to);
  const [y, m, d] = String(row.tgl_utc_str).split('-');
  const tanggalIndo = `${d}/${m}/${y}`;
  const validitasText = `${pad2(fromDt.getUTCHours())}.${pad2(fromDt.getUTCMinutes())} s.d ${pad2(toDt.getUTCHours())}.${pad2(toDt.getUTCMinutes())} UTC`;
  const issuedTimeUtc = `${pad2(fromDt.getUTCHours())}.${pad2(fromDt.getUTCMinutes())}`;

  // Lookup TTD for forecaster & verifikator
  const lookupTtd = async (nameOrUsername) => {
    if (!nameOrUsername) return '';
    const q = await pool.query(
      `SELECT ttd_path FROM admin_users
       WHERE UPPER(TRIM(COALESCE(display_name, username))) = UPPER(TRIM($1))
          OR UPPER(TRIM(username)) = UPPER(TRIM($1))
       LIMIT 1`,
      [nameOrUsername]
    );
    return q.rows[0]?.ttd_path || '';
  };

  const [forecasterTtd, verifikatorTtd] = await Promise.all([
    lookupTtd(row.forecaster),
    lookupTtd(row.verifikator),
  ]);

  const pdfDir = path.join(__dirname, '..', 'uploads', 'pdfs');
  if (!fs.existsSync(pdfDir)) fs.mkdirSync(pdfDir, { recursive: true });

  const prefix = row.warning_type === 'WS_WRNG' ? 'WS_WRNG' : 'AD_WRNG';
  const fileName = `${prefix}_${row.tgl_utc_str}_NO${row.seq_no}_${row.id}.pdf`;
  const outputPath = path.join(pdfDir, fileName);
  const relPdfPath = `/uploads/pdfs/${fileName}`;

  await generateAerodromeWarningPDF(
    {
      warningType: row.warning_type,
      actionType: row.action_type,
      seqNo: row.seq_no,
      tanggalIndo,
      validitasText,
      issuedTimeUtc,
      narrativeText: row.narrative_text || '',
      remarkTrend: row.remark_trend || '',
      icaoMessage: row.icao_message,
      forecaster: row.forecaster || '',
      nip: row.nip || '',
      verifikator: row.verifikator || '',
      verifikatorNip: row.verifikator_nip || '',
      forecasterTtd,
      verifikatorTtd,
    },
    outputPath
  );

  await pool.query(
    'UPDATE database_aerodrome_warnings SET pdf_file_path = $1, updated_at = NOW() WHERE id = $2',
    [relPdfPath, id]
  );

  return { relPdfPath, fileName };
}

// POST /api/aerodrome/:id/generate-pdf
router.post('/:id/generate-pdf', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ status: 'error', error: 'ID tidak valid' });
    }

    const { rows } = await pool.query(
      `SELECT *, to_char(tgl_utc, 'YYYY-MM-DD') as tgl_utc_str
       FROM database_aerodrome_warnings WHERE id = $1`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', error: 'Data peringatan tidak ditemukan' });
    }

    const { relPdfPath, fileName } = await buildAerodromePdf(rows[0]);
    await recordActivity(req, { type: 'aerodrome', key: id, activity: 'pdf', description: 'PDF dibuat' });

    res.json({
      status: 'success',
      pdfUrl: relPdfPath,
      downloadUrl: `/api/aerodrome/${id}/pdf`,
      fileName,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/aerodrome/:id/pdf — Direct PDF download
router.get('/:id/pdf', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ status: 'error', error: 'ID tidak valid' });
    }
    const { rows } = await pool.query(
      `SELECT *, to_char(tgl_utc, 'YYYY-MM-DD') as tgl_utc_str
       FROM database_aerodrome_warnings WHERE id = $1`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', error: 'Data peringatan tidak ditemukan' });
    }
    let relPath = rows[0].pdf_file_path || '';
    let fullPath = relPath ? path.join(__dirname, '..', relPath.replace(/^\/+/, '')) : '';
    if (!fullPath || !fs.existsSync(fullPath)) {
      // File belum dibuat atau hilang dari uploads/pdfs → buat ulang dari data DB.
      ({ relPdfPath: relPath } = await buildAerodromePdf(rows[0]));
      fullPath = path.join(__dirname, '..', relPath.replace(/^\/+/, ''));
    }
    res.download(fullPath, path.basename(fullPath));
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/aerodrome/:id/send-gts — { force } kirim sandi tersimpan ke GTS lewat webhook n8n
router.post('/:id/send-gts', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) throw httpError(400, 'ID tidak valid');
    const { rows } = await pool.query('SELECT * FROM database_aerodrome_warnings WHERE id = $1', [id]);
    const w = rows[0];
    if (!w) throw httpError(404, 'Peringatan tidak ditemukan');
    const label = w.warning_type === 'WS_WRNG' ? 'WS WRNG' : 'AD WRNG';
    const cancel = w.action_type === 'CANCEL';
    if (!cancel && w.status !== 'ACTIVE') throw httpError(409, 'Peringatan ini sudah dibatalkan atau diakhiri.');
    if (new Date(w.valid_to) <= new Date()) throw httpError(409, 'Masa berlaku peringatan ini sudah lewat.');
    const buletin = String(w.icao_message).replace(/\r\n?/g, '\n').trim();
    if (!/^[A-Z]{4}\d{2} [A-Z]{4} \d{6}( [A-Z]{3})?\n\S/.test(buletin)) {
      throw httpError(400, 'Sandi belum memiliki heading GTS (mis. WOID42 WATT DDHHmm) di baris pertama.');
    }
    const result = await sendBulletin(req, {
      action: 'aerodrome.gts_send', produk: 'aerodrome', jenis: cancel ? `${label} CNL` : label,
      icao: w.station_icao, buletin, detail: { id }, force: req.body?.force === true,
    });
    const hasil = { success: 'success', error: 'error', unknown: 'belum pasti' }[result.status];
    await recordActivity(req, {
      type: 'aerodrome', key: id, activity: 'lifecycle',
      description: `Kirim GTS: ${hasil}. ${result.message}`, details: { gts: result.status },
    });
    res.json(result);
  } catch (err) {
    if (!respondGtsError(res, err)) handleRouteError(res, err, 'Gagal mengirim peringatan ke GTS');
  }
});

// POST /api/aerodrome/:id/end — Pengakhiran warning (BAB V PerBMKG 1/2021)
router.post('/:id/end', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ status: 'error', error: 'ID tidak valid' });
    }

    const { rows } = await pool.query(
      `UPDATE database_aerodrome_warnings
       SET status = 'ENDED', ended_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING *, to_char(tgl_utc, 'YYYY-MM-DD') as tgl_utc_str`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', error: 'Peringatan tidak ditemukan' });
    }

    await auditLog(req, 'aerodrome.end', { id });
    await recordActivity(req, {
      type: 'aerodrome', key: id, activity: 'lifecycle',
      description: 'Peringatan diakhiri (ENDED)', details: { to: 'ENDED' },
    });
    res.json({ status: 'success', message: 'Peringatan diakhiri (ENDED)', item: mapRow(rows[0]) });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// DELETE /api/aerodrome/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ status: 'error', error: 'ID tidak valid' });
    }
    const { rowCount } = await pool.query(
      'DELETE FROM database_aerodrome_warnings WHERE id = $1',
      [id]
    );
    if (rowCount === 0) {
      return res.status(404).json({ status: 'error', error: 'Data tidak ditemukan' });
    }
    await auditLog(req, 'aerodrome.delete', { id });
    await recordActivity(req, { type: 'aerodrome', key: id, activity: 'delete', description: 'Data peringatan dihapus' });
    res.json({ status: 'success', message: 'Data peringatan dihapus' });
  } catch (err) {
    handleRouteError(res, err);
  }
});

module.exports = router;
