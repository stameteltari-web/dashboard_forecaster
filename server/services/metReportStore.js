/**
 * Penyimpanan Met Report (tabel database_met_report, migration 041).
 * Satu laporan per jenis + bandara + jam pengamatan: simpan ulang atau COR mengganti isinya.
 */
const pool = require('../db');

const TEXT_KEYS = ['icao', 'tanggal', 'jam', 'wind', 'windMax', 'windMin', 'windVar', 'vis', 'rvr', 'weather', 'cloud', 't', 'dp', 'qnh', 'qnhInch', 'qfe', 'qfeInch', 'suppl', 'trend', 'issue'];
/** Batas panjang per kolom supaya dokumen selalu muat 1 halaman; kolom lain 20 karakter. Sama dengan lebar kolom tabel. */
const MAX_FIELD = { windVar: 80, vis: 80, rvr: 80, weather: 80, cloud: 80, suppl: 200, trend: 200 };
/** Isian laporan → kolom tabel. */
const COLUMN = {
  issue: 'issue_time', wind: 'wind', windMax: 'wind_max', windMin: 'wind_min', windVar: 'wind_var', vis: 'visibility', rvr: 'rvr',
  weather: 'weather', cloud: 'cloud', t: 'temperature', dp: 'dew_point', qnh: 'qnh', qnhInch: 'qnh_inch', qfe: 'qfe', qfeInch: 'qfe_inch',
  suppl: 'supplementary', trend: 'trend',
};
const KEYS = Object.keys(COLUMN);
const FUTURE_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 31;

const fail = (statusCode, message, data) => Object.assign(new Error(message), { statusCode, data });
const pad2 = (n) => String(n).padStart(2, '0');
const jamUtc = (d) => `${pad2(d.getUTCHours())}.${pad2(d.getUTCMinutes())}`;
const isAdmin = (user) => [user.role, ...(user.roles || [])].some((r) => r === 'admin' || r === 'superadmin');
const nameOf = (user) => user.display_name || user.username;

/** Isian dari client → isian bersih; kolom terlalu panjang ditolak. */
function readFields(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail(400, 'Isian Met Report wajib ada.');
  const fields = { jenis: input.jenis === 'SPECIAL REPORT' ? 'SPECIAL REPORT' : 'MET REPORT', cor: input.cor === true };
  for (const key of TEXT_KEYS) {
    const value = String(input[key] ?? '').trim();
    const max = MAX_FIELD[key] || 20;
    if (value.length > max) throw fail(400, `Isian "${value.slice(0, 25)}…" terlalu panjang (maks. ${max} karakter).`);
    fields[key] = value;
  }
  return fields;
}

async function readObserver(observerId) {
  if (observerId == null || observerId === '') return null;
  const id = Number(observerId);
  if (!Number.isInteger(id)) throw fail(400, 'Observer tidak valid.');
  const { rows } = await pool.query('SELECT id, COALESCE(display_name, username) AS name, ttd_path FROM admin_users WHERE id = $1 AND role = \'forecaster\'', [id]);
  if (!rows.length) throw fail(400, 'Observer tidak ditemukan.');
  return rows[0];
}

async function isReady() {
  const { rows } = await pool.query("SELECT to_regclass('database_met_report') IS NOT NULL AS ok");
  return rows[0].ok;
}
async function assertReady() {
  if (!await isReady()) throw fail(409, 'Met Report belum bisa disimpan: migration 041 belum dijalankan.');
}

function observedAt(fields) {
  const d = fields.tanggal.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const t = fields.jam.match(/^([01]\d|2[0-3])\.([0-5]\d)$/);
  const at = d && t ? new Date(Date.UTC(+d[3], +d[2] - 1, +d[1], +t[1], +t[2])) : null;
  if (!at || at.getUTCDate() !== +d[1] || at.getUTCMonth() !== +d[2] - 1) throw fail(400, 'Tanggal dan jam pengamatan wajib diisi dengan benar.');
  if (at.getTime() > Date.now() + FUTURE_MS) throw fail(400, 'Jam pengamatan belum terjadi. Periksa tanggal dan jamnya (UTC).');
  return at;
}

function toItem(r) {
  const at = new Date(r.observed_at);
  const fields = { jenis: r.report_type, cor: r.is_cor, icao: r.station_icao, tanggal: `${pad2(at.getUTCDate())}/${pad2(at.getUTCMonth() + 1)}/${at.getUTCFullYear()}`, jam: jamUtc(at) };
  for (const key of KEYS) fields[key] = r[COLUMN[key]] || '';
  return {
    id: r.id, observedAt: at.toISOString(), fields,
    observer: r.observer_name ? { id: r.observer_id, name: r.observer_name } : null,
    createdById: r.created_by, createdBy: r.created_by_name, updatedBy: r.updated_by_name, updatedAt: r.updated_at,
    waStatus: r.wa_status, waSentAt: r.wa_sent_at,
  };
}

/**
 * Simpan atau ganti. Tanpa force, laporan milik petugas lain dan COR yang akan ditimpa laporan biasa ditolak (409 SUDAH_ADA).
 * @returns {Promise<{ item, result: 'created'|'updated'|'unchanged' }>}
 */
async function saveReport(user, { fields: input, observerId, force }) {
  const fields = readFields(input);
  if (!/^W[A-Z]{3}$/.test(fields.icao)) throw fail(400, 'Lokasi (ICAO) wajib diisi, mis. WATT.');
  const at = observedAt(fields);
  await assertReady();
  const picked = await readObserver(observerId);
  const own = picked || await readObserver(user.id).catch(() => null); // akun tanpa role forecaster: observer dikosongkan
  const values = KEYS.map((k) => fields[k] || null);
  const cols = KEYS.map((k) => COLUMN[k]);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ins = await client.query(
      `INSERT INTO database_met_report (report_type, station_icao, observed_at, is_cor, observer_id, observer_name, created_by, created_by_name, updated_by, updated_by_name, ${cols.join(', ')})
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $7, $8, ${cols.map((_, i) => `$${i + 9}`).join(', ')})
       ON CONFLICT (report_type, station_icao, observed_at) DO NOTHING RETURNING *`,
      [fields.jenis, fields.icao, at, fields.cor, own?.id ?? null, own?.name ?? null, user.id, nameOf(user), ...values]
    );
    if (ins.rows.length) {
      await client.query('COMMIT');
      return { item: toItem(ins.rows[0]), result: 'created' };
    }
    const { rows: [old] } = await client.query(
      'SELECT * FROM database_met_report WHERE report_type = $1 AND station_icao = $2 AND observed_at = $3 FOR UPDATE', [fields.jenis, fields.icao, at]
    );
    if (!old) throw fail(409, 'Laporan ini baru saja dihapus. Simpan sekali lagi.');
    const sameContent = old.is_cor === fields.cor && KEYS.every((k, i) => (old[COLUMN[k]] || null) === values[i]);
    if (sameContent && (!picked || picked.id === old.observer_id)) {
      await client.query('ROLLBACK');
      return { item: toItem(old), result: 'unchanged' };
    }
    const mine = [old.observer_id, old.updated_by].includes(user.id) || (!old.observer_id && !old.updated_by);
    if (!force && (!mine || (old.is_cor && !fields.cor))) {
      const who = old.observer_name || old.updated_by_name;
      throw fail(409, `${old.report_type}${old.is_cor ? ' COR' : ''} ${fields.icao} ${fields.tanggal} ${fields.jam} UTC sudah tersimpan${who ? ` atas nama ${who}` : ''}.`, { code: 'SUDAH_ADA' });
    }
    const observer = picked || (mine && old.observer_id ? { id: old.observer_id, name: old.observer_name } : own);
    const { rows: [row] } = await client.query(
      `UPDATE database_met_report SET is_cor = $2, observer_id = $3, observer_name = $4, updated_by = $5, updated_by_name = $6, updated_at = NOW(),
              ${sameContent ? '' : 'wa_status = NULL, wa_sent_at = NULL, '}${cols.map((c, i) => `${c} = $${i + 7}`).join(', ')}
        WHERE id = $1 RETURNING *`,
      [old.id, fields.cor, observer?.id ?? null, observer?.name ?? null, user.id, nameOf(user), ...values]
    );
    await client.query('COMMIT');
    return { item: toItem(row), result: 'updated' };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Laporan pada tanggal UTC from..to (YYYY-MM-DD, inklusif). */
async function listReports({ from, to }) {
  const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
  if (!ok(from) || !ok(to)) throw fail(400, 'Tanggal mulai dan selesai wajib diisi.');
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`) + DAY_MS;
  if (end <= start) throw fail(400, 'Tanggal selesai harus sesudah tanggal mulai.');
  if (end - start > MAX_DAYS * DAY_MS) throw fail(400, `Rentang maksimal ${MAX_DAYS} hari.`);
  if (!await isReady()) return { ready: false, items: [] };
  const { rows } = await pool.query(
    'SELECT * FROM database_met_report WHERE observed_at >= $1 AND observed_at < $2 ORDER BY observed_at, report_type, station_icao', [new Date(start), new Date(end)]
  );
  return { ready: true, items: rows.map(toItem) };
}

/** Laporan satu bandara pada rentang waktu [start, end], untuk papan Observer; null bila migration 041 belum dijalankan. */
async function listWindow({ start, end, icao = 'WATT' }) {
  if (!await isReady()) return null;
  const { rows } = await pool.query(
    'SELECT * FROM database_met_report WHERE station_icao = $1 AND observed_at BETWEEN $2 AND $3 ORDER BY observed_at', [icao, new Date(start), new Date(end)]
  );
  return rows.map(toItem);
}

/** Laporan terpilih beserta TTD observernya, urut jam pengamatan. */
async function getReports(ids) {
  await assertReady();
  const { rows } = await pool.query(
    `SELECT r.*, u.ttd_path FROM database_met_report r LEFT JOIN admin_users u ON u.id = r.observer_id
      WHERE r.id = ANY($1::int[]) ORDER BY r.observed_at, r.report_type, r.station_icao`, [ids]
  );
  return rows.map((r) => ({ ...toItem(r), ttdPath: r.ttd_path || '' }));
}

async function deleteReport(user, id) {
  await assertReady();
  const { rows: [row] } = await pool.query('SELECT * FROM database_met_report WHERE id = $1', [id]);
  if (!row) throw fail(404, 'Laporan tidak ditemukan.');
  if (!isAdmin(user) && ![row.observer_id, row.created_by].includes(user.id)) throw fail(403, 'Hanya observer, pembuat laporan, atau admin yang bisa menghapus.');
  await pool.query('DELETE FROM database_met_report WHERE id = $1', [id]);
  return toItem(row);
}

/** Catat hasil kirim WhatsApp; kegagalan mencatat tidak membatalkan pengiriman. */
async function markSent(id, status) {
  if (!Number.isInteger(id)) return;
  try {
    await pool.query('UPDATE database_met_report SET wa_status = $2, wa_sent_at = NOW() WHERE id = $1', [id, status]);
  } catch (err) {
    console.error('[met-report] catat status WA:', err.message);
  }
}

module.exports = { readFields, readObserver, saveReport, listReports, listWindow, getReports, deleteReport, markSent };
