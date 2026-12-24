const router = require('express').Router();
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const { formatTanggalUtc, formatJamUtc } = require('../services/tafVerificationEngine');
const { syncTafFromN8n, upsertTafItems } = require('../services/tafSyncService');
const requireRole = require('../middleware/requireRole');
const auditLog = require('../utils/auditLog');
const { evaluateTafQuality } = require('../services/tafQuality');
const { readGtsCsv } = require('../utils/gtsCsv');

function isAdminUser(user) {
  const roles = Array.isArray(user?.roles) ? user.roles : [];
  return user?.role === 'admin' || user?.role === 'superadmin' || roles.includes('admin') || roles.includes('superadmin');
}

async function getTafWebhookSettings() {
  try {
    const { rows } = await pool.query('SELECT * FROM database_webhook_settings WHERE id = 1');
    if (rows.length > 0) return rows[0];
  } catch {}
  return {
    n8n_secret_key: '',
    taf_schedule_auto_assign_enabled: process.env.ENABLE_TAF_SCHEDULE_AUTO_ASSIGN === 'true',
  };
}

/**
 * Placeholder/hook pencocokan jadwal dinas (di-disable secara default sesuai permintaan)
 */
async function matchForecasterFromSchedule(/* tanggalUtc, jamUtc */) {
  const cfg = await getTafWebhookSettings();
  if (!cfg.taf_schedule_auto_assign_enabled) return null;
  return null;
}

// POST /api/taf-db/webhook - Terima TAF otomatis dari n8n (tanpa nama forecaster)
router.post('/webhook', async (req, res) => {
  try {
    const cfg = await getTafWebhookSettings();
    const expectedKey = cfg.n8n_secret_key || process.env.N8N_SECRET_KEY;
    const key = req.body?.key || req.get('x-n8n-key');
    if (expectedKey && key !== expectedKey) {
      return res.status(401).json({ status: 'error', error: 'Unauthorized' });
    }

    const rawItems = Array.isArray(req.body?.items)
      ? req.body.items
      : Array.isArray(req.body)
      ? req.body
      : [req.body];

    let inserted = 0;
    let updated = 0;

    for (const item of rawItems) {
      const tanggal = formatTanggalUtc(item.tanggal || item.tanggal_utc);
      const jam = formatJamUtc(item.jam || item.jam_utc);
      const sandi = String(item.taf || item.sandi || item.sandi_taf || '').trim();
      const station = String(item.station_icao || item.station || 'WATT').trim().toUpperCase();

      if (!tanggal || !['00', '06', '12', '18'].includes(jam) || !sandi) continue;

      const tafKey = `${tanggal}_${jam}`;
      const autoMatch = await matchForecasterFromSchedule(tanggal, jam);

      const existing = await pool.query('SELECT id, forecaster_name FROM database_taf WHERE taf_key = $1', [tafKey]);
      if (existing.rows.length > 0) {
        await pool.query(
          `UPDATE database_taf
           SET sandi_taf = $1, station_icao = $2, source = 'N8N', updated_at = NOW()
           WHERE taf_key = $3`,
          [sandi, station, tafKey]
        );
        updated++;
      } else {
        await pool.query(
          `INSERT INTO database_taf (taf_key, tanggal_utc, jam_utc, station_icao, sandi_taf, source, forecaster_id, forecaster_name)
           VALUES ($1, $2, $3, $4, $5, 'N8N', $6, $7)`,
          [tafKey, tanggal, jam, station, sandi, autoMatch?.id || null, autoMatch?.name || null]
        );
        inserted++;
      }
    }

    res.json({ status: 'OK', inserted, updated });
  } catch (err) {
    console.error('TAF webhook error:', err);
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// GET /api/taf-db - Daftar TAF dengan filter tanggal/bulan/status assign
router.get('/', requireAuth, async (req, res) => {
  try {
    const { date, month, unassignedOnly, search } = req.query;
    const conditions = [];
    const params = [];

    if (date) {
      params.push(date);
      conditions.push(`t.tanggal_utc = $${params.length}`);
    } else if (month) {
      params.push(`${month}%`);
      conditions.push(`TO_CHAR(t.tanggal_utc, 'YYYY-MM') LIKE $${params.length}`);
    }

    if (unassignedOnly === 'true') {
      conditions.push(`(t.forecaster_name IS NULL OR TRIM(t.forecaster_name) = '')`);
    }

    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(t.sandi_taf ILIKE $${params.length} OR COALESCE(t.forecaster_name, '') ILIKE $${params.length})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const { rows } = await pool.query(
      `SELECT t.*, TO_CHAR(t.tanggal_utc, 'YYYY-MM-DD') AS tanggal_utc,
              v.rata_total AS verified_score, v.status_label AS verification_status
       FROM database_taf t
       LEFT JOIN taf_verification_results v ON v.taf_id = t.id
       ${whereClause}
       ORDER BY t.tanggal_utc DESC, t.jam_utc DESC, t.id DESC
       LIMIT 300`,
      params
    );

    const cfg = await getTafWebhookSettings();
    res.json({
      items: rows.map((r) => ({ ...r, quality: evaluateTafQuality(r.sandi_taf, r.tanggal_utc, r.jam_utc) })),
      scheduleAutoAssignEnabled: Boolean(cfg.taf_schedule_auto_assign_enabled),
    });
  } catch (err) {
    console.error('GET /api/taf-db error:', err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/taf-db - Input / update manual TAF (menggantikan processForm di Form Taf.gs)
router.post('/', requireAuth, async (req, res) => {
  try {
    const { tanggal, jam, taf, forecasterId, forecasterName, stationIcao = 'WATT', forceUpdate = false } = req.body;
    const tgl = formatTanggalUtc(tanggal);
    const jamStr = formatJamUtc(jam);
    const sandi = String(taf || '').trim();

    if (!tgl || !['00', '06', '12', '18'].includes(jamStr) || !sandi) {
      return res.status(400).json({ status: 'ERROR', error: 'Tanggal, jam (00/06/12/18), dan sandi TAF wajib diisi.' });
    }

    const tafKey = `${tgl}_${jamStr}`;
    const existingRes = await pool.query('SELECT * FROM database_taf WHERE taf_key = $1', [tafKey]);

    if (existingRes.rows.length > 0 && !forceUpdate) {
      const ex = existingRes.rows[0];
      return res.json({
        status: 'CONFIRM',
        details: {
          id: ex.id,
          tanggal: tgl,
          jam: jamStr,
          existingTaf: ex.sandi_taf,
          existingForecaster: ex.forecaster_name || 'Belum Di-assign',
        },
      });
    }

    let resolvedForecasterId = forecasterId || null;
    let resolvedForecasterName = forecasterName ? String(forecasterName).trim() : null;

    if (resolvedForecasterId && !resolvedForecasterName) {
      const uRes = await pool.query(
        'SELECT id, COALESCE(display_name, username) AS name FROM admin_users WHERE id = $1',
        [resolvedForecasterId]
      );
      if (uRes.rows.length > 0) resolvedForecasterName = uRes.rows[0].name;
    }

    const actor = req.user?.display_name || req.user?.username || 'manual';

    if (existingRes.rows.length > 0) {
      const { rows } = await pool.query(
        `UPDATE database_taf
         SET sandi_taf = $1,
             station_icao = $2,
             source = 'MANUAL',
             forecaster_id = COALESCE($3, forecaster_id),
             forecaster_name = COALESCE($4, forecaster_name),
             assigned_by = CASE WHEN $4 IS NOT NULL THEN $5 ELSE assigned_by END,
             assigned_at = CASE WHEN $4 IS NOT NULL THEN NOW() ELSE assigned_at END,
             updated_at = NOW()
         WHERE taf_key = $6
         RETURNING *`,
        [sandi, stationIcao.toUpperCase(), resolvedForecasterId, resolvedForecasterName, actor, tafKey]
      );
      return res.json({
        status: 'SUCCESS',
        message: `Data TAF (${tgl} jam ${jamStr}Z) berhasil diperbarui.`,
        item: rows[0],
      });
    }

    const { rows } = await pool.query(
      `INSERT INTO database_taf
       (taf_key, tanggal_utc, jam_utc, station_icao, sandi_taf, source, forecaster_id, forecaster_name, assigned_by, assigned_at)
       VALUES ($1, $2, $3, $4, $5, 'MANUAL', $6, $7, $8, $9)
       RETURNING *`,
      [
        tafKey,
        tgl,
        jamStr,
        stationIcao.toUpperCase(),
        sandi,
        resolvedForecasterId,
        resolvedForecasterName,
        resolvedForecasterName ? actor : null,
        resolvedForecasterName ? new Date() : null,
      ]
    );

    res.json({
      status: 'SUCCESS',
      message: `Data TAF baru (${tgl} jam ${jamStr}Z) berhasil disimpan.`,
      item: rows[0],
    });
  } catch (err) {
    console.error('POST /api/taf-db error:', err);
    res.status(500).json({ status: 'ERROR', error: err.message });
  }
});

// POST /api/taf-db/sync - Get Manual TAF dari n8n
router.post('/sync', requireAuth, async (req, res) => {
  try {
    const result = await syncTafFromN8n();
    res.json({ status: 'OK', ...result });
  } catch (err) {
    console.error('POST /api/taf-db/sync error:', err);
    res.status(500).json({ status: 'ERROR', error: `Gagal mengambil TAF dari n8n: ${err.message}` });
  }
});

// POST /api/taf-db/import-csv - Import TAF dari file ekspor GTS (CSV). Khusus admin/superadmin.
// Body: { csv: "<isi file>", fileName? }. Slot TAF dibaca dari masa berlaku di sandi; forecaster yang
// sudah di-assign dipertahankan; versi COR/AMD menimpa versi asli.
router.post('/import-csv', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { csv, fileName } = req.body || {};
    if (!csv || typeof csv !== 'string') return res.status(400).json({ status: 'ERROR', error: 'Isi file CSV kosong.' });
    const parsed = readGtsCsv(csv, 'taf');
    if (!parsed.items.length) {
      return res.status(400).json({ status: 'ERROR', error: `Tidak ada baris TAF di file ini (${parsed.totalRows} baris, ${parsed.otherType} bukan TAF).` });
    }
    const result = await upsertTafItems(parsed.items, { source: 'MANUAL' });
    await auditLog(req, 'taf.import_csv', { fileName: fileName || null, rows: parsed.totalRows, inserted: result.insertedCount, updated: result.updatedCount });
    res.json({
      status: 'OK',
      ...result,
      ignoredRows: parsed.otherType + parsed.invalid,
      message: `Import CSV: ${result.insertedCount} TAF baru, ${result.updatedCount} diperbarui${result.skippedCount ? `, ${result.skippedCount} dilewati` : ''} dari ${parsed.items.length} baris TAF.`,
    });
  } catch (err) {
    console.error('POST /api/taf-db/import-csv error:', err);
    res.status(err.statusCode || 500).json({ status: 'ERROR', error: err.statusCode ? err.message : `Gagal import CSV TAF: ${err.message}` });
  }
});

// PATCH /api/taf-db/:id/assign - Assign forecaster (terkunci setelah ada pembuat kecuali admin)
router.patch('/:id/assign', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { forecasterId, forecasterName, selfAssign } = req.body;

    const existingRes = await pool.query('SELECT id, forecaster_name FROM database_taf WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) return res.status(404).json({ error: 'Data TAF tidak ditemukan.' });

    const alreadyAssigned = existingRes.rows[0].forecaster_name && existingRes.rows[0].forecaster_name.trim() !== '';
    if (alreadyAssigned && !isAdminUser(req.user)) {
      return res.status(403).json({
        error: 'Pembuat TAF sudah di-assign dan terkunci. Hanya admin yang dapat mengubahnya.',
      });
    }

    let targetId = forecasterId || null;
    let targetName = forecasterName ? String(forecasterName).trim() : null;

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
      return res.status(400).json({ error: 'Nama forecaster wajib dipilih.' });
    }

    const actor = req.user.display_name || req.user.username;
    const { rows } = await pool.query(
      `UPDATE database_taf
       SET forecaster_id = $1, forecaster_name = $2, assigned_by = $3, assigned_at = NOW(), updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [targetId, targetName, actor, id]
    );

    if (rows.length === 0) return res.status(404).json({ error: 'Data TAF tidak ditemukan.' });

    // Sinkronkan juga ke tabel hasil verifikasi jika sudah pernah diverifikasi
    await pool.query(
      'UPDATE taf_verification_results SET forecaster_name = $1, updated_at = NOW() WHERE taf_id = $2',
      [targetName, id]
    );

    res.json({ status: 'OK', item: rows[0] });
  } catch (err) {
    console.error('PATCH /api/taf-db/:id/assign error:', err);
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/taf-db/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM database_taf WHERE id = $1', [req.params.id]);
    if (rowCount === 0) return res.status(404).json({ error: 'Data TAF tidak ditemukan.' });
    res.json({ status: 'OK' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
