// Riwayat input untuk modal "Cari Template" (Harian, Mingguan, Bandara).
// Mengambil poin narasi dari 1–3 input tersimpan terakhir sebagai pilihan template.
// Hanya baca; jumlah diatur per produk di data_dashboard_products.json (recentInputCount).
const dashboardProductsService = require('../services/dashboardProductsService');
const { sanitizeHtml, flattenNarrative, requireDate } = require('./security');

const DEFAULT_RECENT_INPUT_COUNT = 3;
const MAX_RECENT_INPUT_COUNT = 3;

function getRecentInputCount(productId) {
  const settings = dashboardProductsService.getConfig()?.productSettings?.[productId] || {};
  const n = Number.parseInt(settings.recentInputCount, 10);
  if (!Number.isInteger(n)) return DEFAULT_RECENT_INPUT_COUNT;
  return Math.min(Math.max(n, 0), MAX_RECENT_INPUT_COUNT);
}

// Tanggal form yang sedang dibuka tidak ikut ditampilkan (itu ranah recall).
function parseExcludeDate(value) {
  if (value === undefined || value === null || value === '') return null;
  requireDate(value, 'exclude');
  return value;
}

function plainKey(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function toPoints(value) {
  let list;
  if (Array.isArray(value)) list = value;
  else if (typeof value === 'string') list = value.split('|||');
  else return [];
  return list
    .filter((v) => typeof v === 'string')
    .map((v) => flattenNarrative(sanitizeHtml(v)).trim())
    .filter((v) => plainKey(v));
}

/**
 * rows: baris terbaru lebih dulu. extract(row) → { <field>: string|string[] }.
 * Poin yang sama (teks tanpa format) dari beberapa input hanya ditampilkan sekali,
 * di input yang paling baru.
 */
function buildRecentGroups(rows, extract) {
  const seen = {};
  return rows.map((row) => {
    const raw = extract(row) || {};
    const fields = {};
    for (const [field, value] of Object.entries(raw)) {
      if (!seen[field]) seen[field] = new Set();
      fields[field] = toPoints(value).filter((html) => {
        const key = plainKey(html);
        if (seen[field].has(key)) return false;
        seen[field].add(key);
        return true;
      });
    }
    return { tglId: row.tgl_id, forecaster: row.forecaster || '', fields };
  });
}

function parseJson(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch (_e) { return {}; }
}

/**
 * Handler GET /recent untuk tabel produk berkunci tgl_id.
 * table: nama tabel tetap (bukan input pengguna).
 */
function recentHandler({ productId, table, columns, extract }) {
  const pool = require('../db');
  const { handleRouteError } = require('./security');
  return async (req, res) => {
    try {
      const count = getRecentInputCount(productId);
      const exclude = parseExcludeDate(req.query.exclude);
      if (count === 0) return res.json({ status: 'success', count: 0, items: [] });
      const { rows } = await pool.query(
        `SELECT to_char(tgl_id, 'YYYY-MM-DD') AS tgl_id, forecaster, ${columns}
         FROM ${table}
         WHERE ($1::date IS NULL OR tgl_id <> $1::date)
         ORDER BY tgl_id DESC
         LIMIT $2`,
        [exclude, count]
      );
      res.json({ status: 'success', count, items: buildRecentGroups(rows, extract) });
    } catch (err) {
      handleRouteError(res, err);
    }
  };
}

module.exports = {
  DEFAULT_RECENT_INPUT_COUNT,
  MAX_RECENT_INPUT_COUNT,
  getRecentInputCount,
  buildRecentGroups,
  recentHandler,
  parseJson,
};
