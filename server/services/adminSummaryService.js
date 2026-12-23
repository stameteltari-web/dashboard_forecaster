/**
 * Ringkasan Admin: hal yang menunggu admin, kesehatan sistem, jadwal, dan statistik akun.
 * Hanya baca. Tiap bagian dihitung terpisah: satu bagian gagal tidak menjatuhkan halaman.
 */
const pool = require('../db');
const dispatchTracker = require('./sosmedDispatchTracker');
const { latestAuditLogs } = require('./auditLogService');
const { listMigrationFiles } = require('../utils/migrationRunner');
const { getWitaNow } = require('../utils/scheduleHelpers');

const SOSMED_DAYS = 7;
const METAR_STALE_HOURS = 7; // sync otomatis tiap 6 jam; sama dengan kartu Data METAR di dashboard

async function safe(name, fn) {
  try {
    return await fn();
  } catch (err) {
    console.warn(`[admin-summary] ${name}:`, err.message);
    return null;
  }
}

async function countPendingSwaps() {
  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM shift_swap_requests WHERE status = 'PENDING_ADMIN'");
  return rows[0].n;
}

async function countSosmedProblems(today) {
  const { rows } = await pool.query(
    `SELECT type, tgl, status_sosmed FROM (
       SELECT 'harian' AS type, TO_CHAR(tgl_id, 'YYYY-MM-DD') AS tgl, status_sosmed FROM database_harian
       UNION ALL SELECT 'mingguan', TO_CHAR(tgl_id, 'YYYY-MM-DD'), status_sosmed FROM database_prospek
       UNION ALL SELECT 'bandara', TO_CHAR(tgl_id, 'YYYY-MM-DD'), status_sosmed FROM database_bandara
     ) p
     WHERE status_sosmed IN ('ERROR', 'Belum Dikonfirmasi', 'Sending')
       AND tgl >= TO_CHAR($1::date - $2::int, 'YYYY-MM-DD')`,
    [today, SOSMED_DAYS]
  );
  // 'Sending' tanpa proses kirim aktif = Belum Dikonfirmasi (sama dengan dashboard).
  return rows.filter((r) => r.status_sosmed !== 'Sending' || !dispatchTracker.isActive(r.type, r.tgl)).length;
}

async function countMissingTtd() {
  const { rows } = await pool.query(
    "SELECT COUNT(*)::int AS n FROM admin_users WHERE role = 'forecaster' AND COALESCE(ttd_path, '') = ''"
  );
  return rows[0].n;
}

async function accountStats() {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE last_login IS NULL)::int AS never,
            COUNT(*) FILTER (WHERE last_login >= NOW() - INTERVAL '7 days')::int AS active7,
            COUNT(*) FILTER (WHERE roles && ARRAY['admin', 'superadmin']::text[] OR role IN ('admin', 'superadmin'))::int AS admins
     FROM admin_users`
  );
  return rows[0];
}

async function scheduleStatus(today) {
  const [y, m] = today.split('-').map(Number);
  const months = [{ month: m, year: y }, m === 12 ? { month: 1, year: y + 1 } : { month: m + 1, year: y }];
  const { rows } = await pool.query(
    'SELECT month, year, status FROM monthly_schedules WHERE (month = $1 AND year = $2) OR (month = $3 AND year = $4)',
    [months[0].month, months[0].year, months[1].month, months[1].year]
  );
  return months.map((x) => ({ ...x, status: rows.find((r) => r.month === x.month && r.year === x.year)?.status || null }));
}

async function databaseHealth() {
  const t = Date.now();
  await pool.query('SELECT 1');
  return { state: 'ok', text: `Terhubung (${Date.now() - t} ms)` };
}

async function metarHealth(settings) {
  const { rows } = await pool.query(
    'SELECT status, created_at FROM metar_sync_logs ORDER BY created_at DESC, id DESC LIMIT 1'
  );
  if (settings && settings.metar_auto_sync_enabled === false) return { state: 'warn', text: 'Sinkronisasi otomatis dimatikan', at: rows[0]?.created_at };
  if (!rows[0]) return { state: 'warn', text: 'Belum pernah sinkron' };
  if (rows[0].status !== 'SUCCESS') return { state: 'error', text: 'Sinkronisasi terakhir gagal', at: rows[0].created_at };
  const hours = (Date.now() - new Date(rows[0].created_at).getTime()) / 3600000;
  if (hours > METAR_STALE_HOURS) return { state: 'warn', text: `Tidak ada sinkronisasi lebih dari ${METAR_STALE_HOURS} jam`, at: rows[0].created_at };
  return { state: 'ok', text: 'Sinkron terakhir berhasil', at: rows[0].created_at };
}

function tafWebhookHealth(settings) {
  const configured = Boolean((settings?.n8n_taf_webhook_url || process.env.N8N_TAF_WEBHOOK_URL || '').trim());
  return configured ? { state: 'ok', text: 'Alamat sudah diisi' } : { state: 'warn', text: 'Alamat belum diisi' };
}

async function migrationHealth() {
  const { rows: t } = await pool.query("SELECT to_regclass('public.schema_migrations') IS NOT NULL AS ada");
  if (!t[0].ada) return { state: 'warn', text: 'Migration belum dicatat di database ini' };
  const { rows } = await pool.query('SELECT filename FROM schema_migrations');
  const done = new Set(rows.map((r) => r.filename));
  const pending = listMigrationFiles().filter((f) => !done.has(f));
  return pending.length === 0
    ? { state: 'ok', text: 'Semua sudah dijalankan' }
    : { state: 'warn', text: `${pending.length} belum dijalankan` };
}

async function getAdminSummary() {
  const today = getWitaNow().dateStr;
  const settings = await safe('settings', async () =>
    (await pool.query('SELECT metar_auto_sync_enabled, n8n_taf_webhook_url FROM database_webhook_settings WHERE id = 1')).rows[0] || null);

  const [swaps, sosmed, ttd, accounts, schedules, activity, db, metar, migration] = await Promise.all([
    safe('swaps', countPendingSwaps),
    safe('sosmed', () => countSosmedProblems(today)),
    safe('ttd', countMissingTtd),
    safe('accounts', accountStats),
    safe('schedules', () => scheduleStatus(today)),
    safe('activity', () => latestAuditLogs(8)),
    safe('database', databaseHealth),
    safe('metar', () => metarHealth(settings)),
    safe('migration', migrationHealth),
  ]);

  const unknown = { state: 'error', text: 'Tidak dapat diperiksa' };
  return {
    generatedAt: new Date().toISOString(),
    // count null = gagal dihitung (ditampilkan sebagai "tidak dapat diperiksa", bukan 0).
    actions: [
      { id: 'swaps', count: swaps },
      { id: 'sosmed', count: sosmed, days: SOSMED_DAYS },
      { id: 'ttd', count: ttd },
    ],
    health: [
      { id: 'database', label: 'Database', ...(db || unknown) },
      { id: 'metar', label: 'Sinkronisasi METAR', ...(metar || unknown) },
      { id: 'taf', label: 'Webhook TAF', ...tafWebhookHealth(settings) },
      { id: 'migration', label: 'Migration', ...(migration || unknown) },
    ],
    schedules,
    accounts,
    activity,
  };
}

module.exports = { getAdminSummary };
