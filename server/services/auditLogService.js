const pool = require('../db');
const { requireDate } = require('../utils/security');
const { AUDIT_GROUPS, labelOf, actionsMatchingLabel } = require('../config/auditActions');

const SELECT_LOG = `
  SELECT l.id, l.username, COALESCE(u.display_name, l.username, 'system') AS name,
         l.action, l.details, l.ip_address, l.created_at
  FROM audit_logs l
  LEFT JOIN admin_users u ON u.id = l.user_id`;

function mapLog(r) {
  return {
    id: r.id,
    name: r.name,
    username: r.username,
    action: r.action,
    label: labelOf(r.action),
    details: r.details || {},
    ip: r.ip_address,
    createdAt: r.created_at,
  };
}

function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

/** Daftar audit log terpaginasi. Tanggal from/to dibaca sebagai hari WITA. */
async function listAuditLogs({ q, group, from, to, page, pageSize } = {}) {
  const where = [];
  const params = [];
  const add = (value) => `$${params.push(value)}`;

  if (from) {
    requireDate(from, 'from');
    where.push(`l.created_at >= (${add(from)}::date)::timestamp AT TIME ZONE 'Asia/Makassar'`);
  }
  if (to) {
    requireDate(to, 'to');
    where.push(`l.created_at < (${add(to)}::date + 1)::timestamp AT TIME ZONE 'Asia/Makassar'`);
  }
  if (group) {
    const g = AUDIT_GROUPS.find((x) => x.id === group);
    if (!g) {
      const err = new Error('Kelompok aktivitas tidak dikenal');
      err.statusCode = 400;
      throw err;
    }
    where.push(`l.action LIKE ANY(${add(g.prefixes.map((p) => `${escapeLike(p)}%`))}::text[])`);
  }
  const keyword = String(q || '').trim().slice(0, 100);
  if (keyword) {
    const like = add(`%${escapeLike(keyword)}%`);
    where.push(`(l.username ILIKE ${like} OR u.display_name ILIKE ${like} OR l.action ILIKE ${like}
      OR l.details::text ILIKE ${like} OR l.action = ANY(${add(actionsMatchingLabel(keyword))}::text[]))`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const size = Math.min(Math.max(parseInt(pageSize, 10) || 25, 1), 100);
  const { rows: countRows } = await pool.query(
    `SELECT COUNT(*)::int AS total FROM audit_logs l LEFT JOIN admin_users u ON u.id = l.user_id ${whereSql}`,
    params
  );
  const total = countRows[0].total;
  const current = Math.min(Math.max(parseInt(page, 10) || 1, 1), Math.max(1, Math.ceil(total / size)));
  const { rows } = await pool.query(
    `${SELECT_LOG} ${whereSql} ORDER BY l.created_at DESC, l.id DESC LIMIT ${add(size)} OFFSET ${add((current - 1) * size)}`,
    params
  );
  return {
    items: rows.map(mapLog),
    total,
    page: current,
    pageSize: size,
    groups: AUDIT_GROUPS.map(({ id, label }) => ({ id, label })),
  };
}

async function latestAuditLogs(limit) {
  const { rows } = await pool.query(`${SELECT_LOG} ORDER BY l.created_at DESC, l.id DESC LIMIT $1`, [limit]);
  return rows.map(mapLog);
}

module.exports = { listAuditLogs, latestAuditLogs };
