/** GenME45 — sandi SYNOP, kelembapan, bola basah, dan keadaan tanah dari n8n → formulir ME.45. Tidak menyimpan ke database. */
const router = require('express').Router();
const requireAuth = require('../middleware/requireAuth');
const { requireDate, handleRouteError } = require('../utils/security');
const { COLUMNS, EXTRA_COLUMNS } = require('../utils/me45');
const { updateDay, rowsOf, storedDay } = require('../services/me45Store');
const { buildXlsx } = require('../utils/simpleXlsx');

const badRequest = (msg) => Object.assign(new Error(msg), { statusCode: 400 });

function readRange(body = {}) {
  requireDate(body.date, 'Tanggal');
  const { date } = body;
  const from = body.from ?? 0;
  const to = body.to ?? 23;
  if (![from, to].every((h) => Number.isInteger(h) && h >= 0 && h <= 23) || from > to) throw badRequest('Jam harus 00–23 UTC dan jam awal tidak boleh melewati jam akhir.');
  const start = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(start)) throw badRequest('Tanggal tidak valid.');
  if (start > Date.now()) throw badRequest('Tanggal belum terjadi (UTC).');
  return { date, from, to };
}

function sendError(res, err, fallback) {
  if (err.upstream) return res.status(502).json({ status: 'error', error: err.message });
  return handleRouteError(res, err, fallback);
}

// POST /api/me45 — { date: YYYY-MM-DD (UTC), from?, to?, refresh? } → baris formulir
router.post('/', requireAuth, async (req, res) => {
  try {
    const range = readRange(req.body);
    const { entry, fetchedFrom, added, warning } = await updateDay(range, req.body.refresh === true);
    res.json({ status: 'ok', ...range, columns: COLUMNS, extraColumns: EXTRA_COLUMNS, rows: rowsOf(entry, range), otherDates: entry.otherDates, fetchedFrom, added, warning, fetchedAt: entry.at ? new Date(entry.at).toISOString() : null });
  } catch (err) {
    sendError(res, err, 'Gagal membuat ME45');
  }
});

// POST /api/me45/excel — isi sama dengan yang tampil
router.post('/excel', requireAuth, async (req, res) => {
  try {
    const range = readRange(req.body);
    const entry = storedDay(range.date) || (await updateDay(range, false)).entry;
    const rows = rowsOf(entry, range).filter((r) => r.status !== 'pending');
    if (!rows.some((r) => r.status === 'ok')) throw Object.assign(new Error('Belum ada data synop pada tanggal ini.'), { statusCode: 404 });
    const sheet = (cols) => [cols.map((c) => c.label), ...rows.map((r) => cols.map((c) => r.cells[c.key] ?? ''))];
    const gmt = COLUMNS.find((c) => c.key === 'gmt');
    const file = buildXlsx([{ name: 'ME-45', rows: sheet(COLUMNS) }, { name: 'Kolom SOP 2026', rows: sheet([gmt, ...EXTRA_COLUMNS]) }]);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="ME45_ELTARI_${range.date.replace(/-/g, '')}.xlsx"`);
    res.send(file);
  } catch (err) {
    sendError(res, err, 'Gagal membuat Excel ME45');
  }
});

module.exports = router;
