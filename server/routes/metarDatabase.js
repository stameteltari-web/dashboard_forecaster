const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { syncMetarFromN8n, upsertMetarItems } = require('../services/metarSyncService');
const { hasVersions, NEWEST } = require('../services/metarVersions');
const { formatTanggalUtc } = require('../services/tafVerificationEngine');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { evaluateMetarQuality, buildMetarQualityRecap } = require('../services/metarQuality');
const { readGtsCsv } = require('../utils/gtsCsv');

function isAdminUser(user) {
  const roles = Array.isArray(user?.roles) ? user.roles : [];
  return user?.role === 'admin' || user?.role === 'superadmin' || roles.includes('admin') || roles.includes('superadmin');
}

// POST /api/metar-db/webhook - Terima push METAR dari n8n (opsional)
router.post('/webhook', async (req, res) => {
  try {
    let dbSecret = '';
    try {
      const { rows } = await pool.query('SELECT n8n_secret_key FROM database_webhook_settings WHERE id = 1');
      if (rows.length > 0) dbSecret = rows[0].n8n_secret_key || '';
    } catch {}
    const expectedKey = dbSecret || process.env.N8N_SECRET_KEY;
    const key = req.body?.key || req.get('x-n8n-key');
    if (expectedKey && key !== expectedKey) {
      return res.status(401).json({ status: 'error', error: 'Unauthorized' });
    }

    const rawItems = Array.isArray(req.body?.items)
      ? req.body.items
      : Array.isArray(req.body)
      ? req.body
      : [req.body];

    const result = await upsertMetarItems(rawItems, {
      source: 'N8N_AUTO',
      triggerType: 'WEBHOOK',
      triggeredBy: 'n8n-webhook',
    });

    res.json({ status: 'OK', ...result });
  } catch (err) {
    console.error('METAR webhook error:', err);
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// GET /api/metar-db - List METAR + log sync terakhir
router.get('/', requireAuth, async (req, res) => {
  try {
    const { date, month, unassignedOnly, search } = req.query;
    const conditions = [];
    const params = [];

    if (date) {
      params.push(date);
      conditions.push(`tanggal_utc = $${params.length}`);
    } else if (month) {
      params.push(`${month}%`);
      conditions.push(`TO_CHAR(tanggal_utc, 'YYYY-MM') LIKE $${params.length}`);
    }

    if (unassignedOnly === 'true') {
      conditions.push(`(observer_name IS NULL OR TRIM(observer_name) = '')`);
    }

    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(sandi_metar ILIKE $${params.length} OR COALESCE(observer_name, '') ILIKE $${params.length})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Semua versi ditampilkan; is_latest menandai versi terakhir pada jam & jenis laporan yang sama.
    const source = (await hasVersions())
      ? `(SELECT *, ROW_NUMBER() OVER (PARTITION BY station_icao, slot_at, report_type ORDER BY ${NEWEST}) = 1 AS is_latest FROM database_metar)`
      : 'database_metar';

    const [metarRes, logsRes] = await Promise.all([
      pool.query(
        `SELECT m.*, TO_CHAR(m.tanggal_utc, 'YYYY-MM-DD') AS tanggal_utc
         FROM ${source} m
         ${whereClause}
         ORDER BY m.observed_at DESC NULLS LAST, m.tanggal_utc DESC, m.jam_utc DESC, m.id DESC
         LIMIT 500`,
        params
      ),
      pool.query('SELECT * FROM metar_sync_logs ORDER BY created_at DESC LIMIT 10'),
    ]);

    res.json({
      items: metarRes.rows.map((r) => ({ ...r, quality: evaluateMetarQuality(r.sandi_metar, r.observed_at) })),
      syncLogs: logsRes.rows,
    });
  } catch (err) {
    console.error('GET /api/metar-db error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/metar-db/quality?year=&month=YYYY-MM&observer= - Rekap skor METAR Validator per observer (halaman Performa).
// Hanya versi terakhir tiap laporan yang dihitung, sama dengan tanda is_latest di Data METAR.
router.get('/quality', requireAuth, async (req, res) => {
  try {
    const year = String(req.query.year || new Date().getUTCFullYear());
    const month = req.query.month ? String(req.query.month) : null;
    if (!/^\d{4}$/.test(year) || (month && !/^\d{4}-\d{2}$/.test(month))) {
      return res.status(400).json({ error: 'Tahun atau bulan tidak valid.' });
    }
    const columns = "TO_CHAR(tanggal_utc, 'YYYY-MM-DD') AS tanggal, observed_at, sandi_metar, observer_name";
    const inYear = 'tanggal_utc >= $1::date AND tanggal_utc < $2::date';
    const sql = (await hasVersions())
      ? `SELECT DISTINCT ON (station_icao, slot_at, report_type) ${columns} FROM database_metar
          WHERE ${inYear} ORDER BY station_icao, slot_at, report_type, ${NEWEST}`
      : `SELECT ${columns} FROM database_metar WHERE ${inYear}`;
    const { rows } = await pool.query(sql, [`${year}-01-01`, `${Number(year) + 1}-01-01`]);
    res.json({ year, month, ...buildMetarQualityRecap(rows, { year, month, observer: req.query.observer }) });
  } catch (err) {
    console.error('GET /api/metar-db/quality error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/metar-db/sync - Get Manual METAR dari n8n
router.post('/sync', requireAuth, async (req, res) => {
  try {
    const actor = req.user?.display_name || req.user?.username || 'manual';
    const result = await syncMetarFromN8n({
      triggerType: 'MANUAL',
      triggeredBy: actor,
    });
    res.json({ status: 'OK', ...result });
  } catch (err) {
    console.error('POST /api/metar-db/sync error:', err);
    res.status(500).json({ status: 'ERROR', error: `Gagal mengambil METAR dari n8n: ${err.message}` });
  }
});

// POST /api/metar-db - Input manual satu sandi METAR/SPECI
router.post('/', requireAuth, async (req, res) => {
  try {
    const { tanggal, jam, sandi, observerId, observerName } = req.body;
    const tgl = formatTanggalUtc(tanggal);
    const sandiStr = String(sandi || '').trim();
    const jamStr = String(jam || '00:00').trim();

    if (!tgl || !sandiStr) {
      return res.status(400).json({ error: 'Tanggal dan sandi METAR wajib diisi.' });
    }

    const metarKey = `MANUAL_${tgl}_${jamStr.replace(':', '')}_${Date.now()}`;
    const result = await upsertMetarItems(
      [{ id: metarKey, tanggal: tgl, jam: jamStr, sandi: sandiStr }],
      { source: 'MANUAL', triggerType: 'MANUAL', triggeredBy: req.user?.username || 'manual' }
    );

    if (observerId || observerName) {
      let resolvedName = observerName || null;
      if (observerId && !resolvedName) {
        const uRes = await pool.query('SELECT COALESCE(display_name, username) AS name FROM admin_users WHERE id = $1', [observerId]);
        if (uRes.rows.length > 0) resolvedName = uRes.rows[0].name;
      }
      if (resolvedName) {
        const actor = req.user?.display_name || req.user?.username;
        await pool.query(
          `UPDATE database_metar
           SET observer_id = $1, observer_name = $2, assigned_by = $3, assigned_at = NOW()
           WHERE id = ANY($4::int[]) AND ($5::boolean OR observer_name IS NULL OR TRIM(observer_name) = '')`,
          [observerId || null, resolvedName, actor, result.ids, isAdminUser(req.user)]
        );
      }
    }

    res.json({ status: 'OK', ...result });
  } catch (err) {
    console.error('POST /api/metar-db error:', err);
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/metar-db/:id/assign - Assign Observer ke baris METAR (terkunci setelah di-assign kecuali admin)
router.patch('/:id/assign', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { observerId, observerName, selfAssign } = req.body;

    const existingRes = await pool.query('SELECT id, observer_name FROM database_metar WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) return res.status(404).json({ error: 'Data METAR tidak ditemukan.' });

    const alreadyAssigned = existingRes.rows[0].observer_name && existingRes.rows[0].observer_name.trim() !== '';
    if (alreadyAssigned && !isAdminUser(req.user)) {
      return res.status(403).json({
        error: 'Observer METAR sudah di-assign dan terkunci. Hanya admin yang dapat mengubahnya.',
      });
    }

    let targetId = observerId || null;
    let targetName = observerName ? String(observerName).trim() : null;

    if (selfAssign) {
      targetId = req.user.id;
      targetName = req.user.display_name || req.user.username;
    } else if (targetId && !targetName) {
      const uRes = await pool.query(
        'SELECT id, COALESCE(display_name, username) AS name FROM admin_users WHERE id = $1',
        [targetId]
      );
      if (uRes.rows.length > 0) targetName = uRes.rows[0].name;
    }

    if (!targetName) {
      return res.status(400).json({ error: 'Nama observer wajib dipilih.' });
    }

    const actor = req.user.display_name || req.user.username;
    const { rows } = await pool.query(
      `UPDATE database_metar
       SET observer_id = $1, observer_name = $2, assigned_by = $3, assigned_at = NOW(), updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [targetId, targetName, actor, id]
    );

    if (rows.length === 0) return res.status(404).json({ error: 'Data METAR tidak ditemukan.' });
    res.json({ status: 'OK', item: rows[0] });
  } catch (err) {
    console.error('PATCH /api/metar-db/:id/assign error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/metar-db/import-csv - Import METAR/SPECI dari file ekspor GTS (CSV). Khusus admin/superadmin.
// Diproses urut waktu diterima, versi asli dan COR tersimpan sebagai baris terpisah.
router.post('/import-csv', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { csv, fileName } = req.body || {};
    if (!csv || typeof csv !== 'string') return res.status(400).json({ status: 'ERROR', error: 'Isi file CSV kosong.' });
    const parsed = readGtsCsv(csv, ['metar', 'speci']);
    if (!parsed.items.length) {
      return res.status(400).json({ status: 'ERROR', error: `Tidak ada baris METAR/SPECI di file ini (${parsed.totalRows} baris, ${parsed.otherType} bukan METAR).` });
    }
    const items = parsed.items
      .slice()
      .sort((a, b) => (Date.parse(a.received_timestamp) || 0) - (Date.parse(b.received_timestamp) || 0));
    const result = await upsertMetarItems(items, {
      source: 'MANUAL',
      triggerType: 'MANUAL',
      triggeredBy: `CSV ${req.user?.username || 'admin'}`.slice(0, 100),
    });
    await auditLog(req, 'metar.import_csv', { fileName: fileName || null, rows: parsed.totalRows, inserted: result.insertedCount, updated: result.updatedCount });
    res.json({
      status: 'OK',
      ...result,
      ignoredRows: parsed.otherType + parsed.invalid,
      message: `Import CSV: ${result.insertedCount} METAR baru, ${result.updatedCount} sudah ada, dari ${parsed.items.length} baris.`,
    });
  } catch (err) {
    console.error('POST /api/metar-db/import-csv error:', err);
    res.status(err.statusCode || 500).json({ status: 'ERROR', error: err.statusCode ? err.message : `Gagal import CSV METAR: ${err.message}` });
  }
});

// POST /api/metar-db/assign-bulk - Assign Observer untuk beberapa baris METAR sekaligus
router.post('/assign-bulk', requireAuth, async (req, res) => {
  try {
    const { ids, observerId, observerName, selfAssign } = req.body;
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Pilih minimal satu baris METAR.' });
    }

    let targetId = observerId || null;
    let targetName = observerName ? String(observerName).trim() : null;

    if (selfAssign) {
      targetId = req.user.id;
      targetName = req.user.display_name || req.user.username;
    } else if (targetId && !targetName) {
      const uRes = await pool.query(
        'SELECT id, COALESCE(display_name, username) AS name FROM admin_users WHERE id = $1',
        [targetId]
      );
      if (uRes.rows.length > 0) targetName = uRes.rows[0].name;
    }

    if (!targetName) {
      return res.status(400).json({ error: 'Nama observer wajib dipilih.' });
    }

    const actor = req.user.display_name || req.user.username;
    const idList = ids.map((x) => parseInt(x, 10)).filter(Boolean);
    const adminBypass = isAdminUser(req.user);

    const { rowCount } = await pool.query(
      `UPDATE database_metar
       SET observer_id = $1, observer_name = $2, assigned_by = $3, assigned_at = NOW(), updated_at = NOW()
       WHERE id = ANY($4::int[])
       ${adminBypass ? '' : "AND (observer_name IS NULL OR TRIM(observer_name) = '')"}`,
      [targetId, targetName, actor, idList]
    );

    if (rowCount === 0 && !adminBypass) {
      return res.status(403).json({
        error: 'Semua baris METAR yang dipilih sudah memiliki observer. Hanya admin yang dapat mengubahnya.',
      });
    }

    res.json({ status: 'OK', updatedCount: rowCount, observerName: targetName });
  } catch (err) {
    console.error('POST /api/metar-db/assign-bulk error:', err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/metar-db/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM database_metar WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Data METAR tidak ditemukan.' });
    res.json({ status: 'OK' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
