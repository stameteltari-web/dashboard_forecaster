// Riwayat aktivitas & versi konten per record produk (tabel product_activity_logs, migration 032).
// Pencatatan tidak pernah memblokir aksi utama: kegagalan hanya di-log (pola sama dengan auditLog).
const pool = require('../db');
const { TABLE_MAP } = require('./tableHelper');
const { publishProduct } = require('./realtimeEvents');

const ACTIVITIES = ['create', 'update', 'qc', 'sosmed', 'pdf', 'download', 'lifecycle', 'delete'];
const CONTENT_ACTIVITIES = ['create', 'update'];
// Simpan ulang (mis. auto-save) oleh user yang sama dalam rentang ini digabung ke satu event.
const MERGE_WINDOW_MINUTES = 10;
// Kolom besar/teknis yang tidak perlu disimpan di snapshot versi.
const SNAPSHOT_EXCLUDE = /(_base64$|^previews_json$|^resume_url$|^inserted$|_str$)/;

let missingTableWarned = false;

function isTableMissing(err) {
  return err && err.code === '42P01';
}

function warnOnce(err) {
  if (isTableMissing(err)) {
    if (!missingTableWarned) {
      console.warn('[activity] tabel product_activity_logs belum ada (jalankan migration 032). Riwayat tidak dicatat.');
      missingTableWarned = true;
    }
    return;
  }
  console.warn('[activity] skipped:', err.message);
}

function toDateKey(value) {
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(value ?? '').slice(0, 10);
}

/** Kunci record: tgl_id (YYYY-MM-DD) untuk Harian/Mingguan/Bandara, id untuk produk lain. */
function recordKeyOf(type, rowOrKey) {
  if (rowOrKey && typeof rowOrKey === 'object' && !(rowOrKey instanceof Date)) {
    if (type === 'harian' || type === 'mingguan' || type === 'bandara') return toDateKey(rowOrKey.tgl_id);
    return String(rowOrKey.id);
  }
  if (type === 'harian' || type === 'mingguan' || type === 'bandara') return toDateKey(rowOrKey);
  return String(rowOrKey);
}

function buildSnapshot(row) {
  if (!row || typeof row !== 'object') return null;
  const out = {};
  Object.entries(row).forEach(([k, v]) => {
    if (SNAPSHOT_EXCLUDE.test(k)) return;
    out[k] = v instanceof Date ? (k === 'tgl_id' || k === 'tgl_utc' ? toDateKey(v) : v.toISOString()) : v;
  });
  return out;
}

function actorOf(req, fallbackName) {
  const u = req?.user;
  if (u?.id) return { id: u.id, name: u.display_name || u.username || 'Pengguna' };
  return { id: null, name: fallbackName || 'Sistem' };
}

/**
 * Catat satu aktivitas.
 * @param {object} req  - request Express (identitas dari req.user)
 * @param {object} opts - { type, key | row, activity, description, details, snapshotRow, actorName }
 */
async function recordActivity(req, opts) {
  publishProduct(req, opts); // dashboard & form lain ikut diperbarui
  try {
    const { type, activity } = opts;
    if (!TABLE_MAP[type] || !ACTIVITIES.includes(activity)) return;
    const key = recordKeyOf(type, opts.row ?? opts.key);
    if (!key) return;
    const actor = actorOf(req, opts.actorName);
    const details = JSON.stringify(opts.details || {});
    const description = opts.description || null;

    if (!CONTENT_ACTIVITIES.includes(activity)) {
      await pool.query(
        `INSERT INTO product_activity_logs (product_type, record_key, activity, user_id, user_name, description, details)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [type, key, activity, actor.id, actor.name, description, details]
      );
      return;
    }

    const snapshot = JSON.stringify(buildSnapshot(opts.snapshotRow || opts.row));

    if (activity === 'update' && actor.id) {
      const merged = await pool.query(
        `UPDATE product_activity_logs SET snapshot = $1, created_at = NOW(), description = COALESCE($2, description)
          WHERE id = (
            SELECT id FROM product_activity_logs
             WHERE product_type = $3 AND record_key = $4 AND activity IN ('create','update')
             ORDER BY created_at DESC, id DESC LIMIT 1
          )
            AND activity = 'update' AND source = 'app' AND user_id = $5
            AND created_at > NOW() - ($6 || ' minutes')::interval
          RETURNING id`,
        [snapshot, description, type, key, actor.id, String(MERGE_WINDOW_MINUTES)]
      );
      if (merged.rowCount > 0) return;
    }

    await pool.query(
      `INSERT INTO product_activity_logs
         (product_type, record_key, activity, user_id, user_name, description, details, snapshot, version_no)
       VALUES ($1::varchar, $2::varchar, $3, $4, $5, $6, $7, $8,
         (SELECT COALESCE(MAX(version_no), 0) + 1 FROM product_activity_logs
           WHERE product_type = $1::varchar AND record_key = $2::varchar AND activity IN ('create','update')))`,
      [type, key, activity, actor.id, actor.name, description, details, snapshot]
    );
  } catch (err) {
    warnOnce(err);
  }
}

/** Status QC saat ini untuk tabel bertanggal (dipakai sebelum QC diubah). */
async function currentQcStatus(type, tglId, keyCol = 'tgl_id') {
  try {
    const table = TABLE_MAP[type];
    if (!table) return null;
    const { rows } = await pool.query(`SELECT status_qc FROM ${table} WHERE ${keyCol === 'id' ? 'id' : 'tgl_id'} = $1`, [tglId]);
    return rows[0]?.status_qc || null;
  } catch {
    return null;
  }
}

module.exports = {
  ACTIVITIES,
  recordActivity,
  recordKeyOf,
  currentQcStatus,
  isTableMissing,
  buildSnapshot,
};
