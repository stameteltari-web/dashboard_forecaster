/** Prakicu Verifikator: input prakicu, curah hujan (CH), rekap bulanan, dan laporan PDF. */
const router = require('express').Router();
const path = require('path');
const os = require('os');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { handleRouteError } = require('../utils/security');
const { WILAYAH, PERIODE, CUACA } = require('../config/prakicu');
const { parseCh } = require('../utils/prakicuVerification');
const { parseTanggal, parsePrakicuJson, parseCsv, parseChGrid } = require('../utils/prakicuParser');
const { readXlsx } = require('../utils/simpleXlsxReader');
const { buildXlsx } = require('../utils/simpleXlsx');
const svc = require('../services/prakicuService');
const { buildPrakicuReportHtml, generatePDF } = require('../services/pdfService');

const WILAYAH_IDS = new Set(WILAYAH.map((w) => w.id));
const CUACA_SET = new Set(CUACA);
const SOURCES = new Set(['json', 'gambar', 'manual']);
const MAX_CH_ITEMS = 12000; // ± 1,5 tahun untuk 22 wilayah

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

function readMonth(value) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(String(value || ''))) throw fail('Bulan wajib berformat YYYY-MM.');
  return String(value);
}
function readDate(value) {
  const tgl = /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? parseTanggal(value) : null;
  if (!tgl) throw fail('Tanggal tidak valid.');
  return tgl;
}

function uploader(field, maxFiles, pattern, message) {
  const run = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: maxFiles },
    fileFilter: (req, file, cb) => (pattern.test(file.originalname) ? cb(null, true) : cb(fail(message))),
  }).array(field, maxFiles);
  return (req, res, next) => run(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return handleRouteError(res, fail('Ukuran berkas maksimal 5 MB.'));
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') return handleRouteError(res, fail(`Maksimal ${maxFiles} berkas sekaligus.`));
    return handleRouteError(res, err.statusCode ? err : fail('Berkas tidak bisa diterima.'));
  });
}
const uploadImages = uploader('images', 2, /\.(jpe?g|png|webp)$/i, 'Gambar harus JPG, PNG, atau WEBP.');
const uploadCh = uploader('file', 1, /\.(csv|txt|xlsx)$/i, 'Berkas curah hujan harus .csv atau .xlsx. Berkas .xls lama: simpan ulang sebagai .xlsx.');

const needReady = async (req, res, next) => {
  try {
    if (!(await svc.isReady())) throw fail('Tabel Prakicu Verifikator belum ada. Admin perlu menjalankan migration 039.', 409);
    next();
  } catch (err) {
    handleRouteError(res, err);
  }
};
const needManager = async (req, res, next) => {
  try {
    if (!(await svc.canManage(req.user.id))) throw fail('Hanya admin dan Ketua Tim Forecaster yang bisa melakukan ini.', 403);
    next();
  } catch (err) {
    handleRouteError(res, err);
  }
};

router.use(requireAuth);

// GET /api/prakicu/options
router.get('/options', async (req, res) => {
  try {
    const [ready, canManage] = await Promise.all([svc.isReady(), svc.canManage(req.user.id)]);
    res.json({ ready, canManage, today: svc.todayWita(), wilayah: WILAYAH.map(({ id, nama, singkat, lokasi }) => ({ id, nama, singkat, lokasi })), periode: PERIODE, cuaca: CUACA });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat Prakicu Verifikator');
  }
});

router.use(needReady);

// ── Rekap & laporan ─────────────────────────────────────────
router.get('/verifikasi', async (req, res) => {
  try {
    res.json(await svc.getVerifikasi(readMonth(req.query.month)));
  } catch (err) {
    handleRouteError(res, err, 'Gagal menghitung verifikasi');
  }
});

router.get('/verifikasi/pdf', async (req, res) => {
  const tmp = path.join(os.tmpdir(), `prakicu-${crypto.randomUUID()}.pdf`);
  try {
    const month = readMonth(req.query.month);
    const [rekap, katim] = await Promise.all([svc.getVerifikasi(month), svc.getKatim()]);
    if (!rekap.harian.length) throw fail('Belum ada tanggal yang punya prakicu dan curah hujan pada bulan ini.', 404);
    await generatePDF(buildPrakicuReportHtml({ rekap, katim, today: svc.todayWita() }), tmp);
    const pdf = await fs.promises.readFile(tmp);
    await auditLog(req, 'prakicu.pdf', { month });
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="Verifikasi_Prakicu_${month}.pdf"` });
    res.send(pdf);
  } catch (err) {
    handleRouteError(res, err, 'Gagal membuat laporan PDF');
  } finally {
    fs.promises.unlink(tmp).catch(() => {});
  }
});

// ── Prakicu harian ──────────────────────────────────────────
router.get('/harian', async (req, res) => {
  try {
    const { start, end } = svc.monthRange(readMonth(req.query.month));
    const [items, ch] = await Promise.all([svc.listPrakicu(start, end), svc.listCh(start, end)]);
    res.json({ items, adaCh: [...new Set(ch.map((c) => c.tgl))] });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat prakicu');
  }
});

/** Hanya wilayah, periode, dan cuaca yang dikenal; wilayah kosong tidak disimpan. */
function readPrakiraan(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail('Isi prakicu wajib dikirim.');
  const data = {};
  for (const [id, row] of Object.entries(input)) {
    if (!WILAYAH_IDS.has(id)) throw fail(`Wilayah "${id.slice(0, 40)}" tidak dikenal.`);
    const isi = {};
    for (const p of PERIODE) {
      const v = row?.[p.id];
      if (!v) continue;
      if (!CUACA_SET.has(v)) throw fail(`Cuaca "${String(v).slice(0, 40)}" tidak dikenal.`);
      isi[p.id] = v;
    }
    if (Object.keys(isi).length) data[id] = isi;
  }
  if (!Object.keys(data).length) throw fail('Isi minimal satu wilayah.');
  return data;
}

async function assertUnlocked(tgl, userId) {
  const { rows } = await pool.query('SELECT 1 FROM curah_hujan_harian WHERE tgl = $1 LIMIT 1', [tgl]);
  if (rows.length && !(await svc.canManage(userId))) {
    throw fail('Curah hujan tanggal ini sudah diisi, jadi prakicunya hanya bisa diubah admin atau Ketua Tim Forecaster.', 403);
  }
}

// POST { tgl, forecasterId, data, source, timpa }
router.post('/harian', async (req, res) => {
  try {
    const tgl = readDate(req.body.tgl);
    const data = readPrakiraan(req.body.data);
    const source = SOURCES.has(req.body.source) ? req.body.source : 'manual';
    const { rows: fc } = await pool.query('SELECT id, COALESCE(display_name, username) AS name FROM admin_users WHERE id = $1', [Number(req.body.forecasterId) || 0]);
    if (!fc.length) throw fail('Pilih forecaster.');
    await assertUnlocked(tgl, req.user.id);
    const values = [tgl, fc[0].id, fc[0].name, JSON.stringify(data), source, req.user.id];
    const { rowCount } = await pool.query(
      `INSERT INTO prakicu_harian (tgl, forecaster_id, forecaster_name, data, source, updated_by) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (tgl) ${req.body.timpa === true
    ? 'DO UPDATE SET forecaster_id = $2, forecaster_name = $3, data = $4, source = $5, updated_by = $6, updated_at = NOW()'
    : 'DO NOTHING'}`,
      values
    );
    if (!rowCount) throw fail('Prakicu tanggal ini sudah tersimpan.', 409);
    await auditLog(req, 'prakicu.save', { tgl, forecaster: fc[0].name, source, wilayah: Object.keys(data).length, timpa: req.body.timpa === true });
    res.json({ status: 'ok', tgl });
  } catch (err) {
    handleRouteError(res, err, 'Gagal menyimpan prakicu');
  }
});

router.delete('/harian/:tgl', needManager, async (req, res) => {
  try {
    const tgl = readDate(req.params.tgl);
    const { rowCount } = await pool.query('DELETE FROM prakicu_harian WHERE tgl = $1', [tgl]);
    if (!rowCount) throw fail('Prakicu tanggal ini tidak ada.', 404);
    await auditLog(req, 'prakicu.delete', { tgl });
    res.json({ status: 'ok' });
  } catch (err) {
    handleRouteError(res, err, 'Gagal menghapus prakicu');
  }
});

// POST { text } — baca berkas JSON, tanpa menyimpan
router.post('/baca-json', (req, res) => {
  try {
    res.json(parsePrakicuJson(req.body.text));
  } catch (err) {
    handleRouteError(res, fail(err.message));
  }
});

// POST multipart images[1..2] + ikon (JSON, hasil pengenalan ikon di browser) — teks dibaca Gemini, tanpa menyimpan
router.post('/baca-gambar', uploadImages, async (req, res) => {
  try {
    if (!req.files?.length) throw fail('Pilih gambar prakicu.');
    let ikon = [];
    try {
      ikon = JSON.parse(req.body.ikon || '[]');
    } catch {
      throw fail('Data ikon tidak valid.');
    }
    res.json(await svc.readPrakicuImages(req.files, ikon));
  } catch (err) {
    handleRouteError(res, err, 'Gagal membaca gambar');
  }
});

// ── Curah hujan ─────────────────────────────────────────────
router.get('/ch', async (req, res) => {
  try {
    const { start, end } = svc.monthRange(readMonth(req.query.month));
    const nilai = {};
    for (const c of await svc.listCh(start, end)) (nilai[c.tgl] ||= {})[c.wilayah] = svc.isiCh(c);
    res.json({ nilai });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat curah hujan');
  }
});

router.get('/ch/template', (req, res) => {
  try {
    const month = readMonth(req.query.month);
    const { days } = svc.monthRange(month);
    const rows = [['Tanggal', ...WILAYAH.map((w) => w.nama)]];
    for (let d = 1; d <= days; d += 1) rows.push([`${month}-${String(d).padStart(2, '0')}`]);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="Curah_Hujan_${month}.xlsx"`,
    });
    res.send(buildXlsx([{ name: `CH ${month}`, rows }]));
  } catch (err) {
    handleRouteError(res, err, 'Gagal membuat template');
  }
});

/** Lembar dengan nilai terbanyak yang dipakai. */
function readChFile(file, opts) {
  const sheets = /\.xlsx$/i.test(file.originalname) ? readXlsx(file.buffer) : [{ name: '', rows: parseCsv(file.buffer.toString('utf8')) }];
  let best = null;
  let error = null;
  for (const s of sheets.filter((x) => x.rows.length)) {
    try {
      const hasil = parseChGrid(s.rows, { ...opts, date1904: s.date1904 });
      if (!best || hasil.nilai.length > best.nilai.length) best = { ...hasil, lembar: sheets.length > 1 ? s.name : '' };
    } catch (err) {
      error ||= err;
    }
  }
  if (!best) throw error || new Error('Berkas ini kosong.');
  return best;
}

// POST multipart file + month, penakaran ('1'), mapping (JSON) — pratinjau impor, tanpa menyimpan
router.post('/ch/baca', needManager, uploadCh, async (req, res) => {
  try {
    const file = req.files?.[0];
    if (!file) throw fail('Pilih berkas curah hujan.');
    const month = readMonth(req.body.month);
    let hasil;
    try {
      const mapping = JSON.parse(req.body.mapping || '{}');
      hasil = readChFile(file, { month, penakaran: req.body.penakaran === '1', mapping: mapping && typeof mapping === 'object' ? mapping : {} });
    } catch (err) {
      throw fail(err.message);
    }
    const today = svc.todayWita();
    const depan = hasil.nilai.filter((v) => v.tgl > today).length;
    const nilai = hasil.nilai.filter((v) => v.tgl <= today);
    const masalah = [...hasil.masalah];
    if (depan) masalah.push(`${depan} nilai bertanggal setelah hari ini, jadi dilewati.`);

    const tanggal = nilai.map((v) => v.tgl).sort();
    const lama = new Map(tanggal.length ? (await svc.listCh(tanggal[0], tanggal.at(-1))).map((c) => [`${c.tgl}|${c.wilayah}`, svc.isiCh(c)]) : []);
    const menimpa = nilai.filter((v) => lama.has(`${v.tgl}|${v.wilayah}`) && lama.get(`${v.tgl}|${v.wilayah}`) !== v.isi).length;
    res.json({ ...hasil, nilai, masalah, menimpa, hari: new Set(tanggal).size, awal: tanggal[0] || null, akhir: tanggal.at(-1) || null });
  } catch (err) {
    handleRouteError(res, err, 'Gagal membaca berkas curah hujan');
  }
});

// PUT { items: [{ tgl, wilayah, isi }] } — isi '' menghapus nilai sel itu
router.put('/ch', needManager, async (req, res) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    if (!items.length) throw fail('Tidak ada perubahan.');
    if (items.length > MAX_CH_ITEMS) throw fail('Terlalu banyak nilai sekaligus. Simpan per beberapa bulan.');
    const today = svc.todayWita();
    const isi = new Map();
    const hapus = new Map();
    for (const it of items) {
      const tgl = readDate(it?.tgl);
      if (!WILAYAH_IDS.has(it.wilayah)) throw fail('Wilayah tidak dikenal.');
      if (tgl > today) throw fail(`Tanggal ${tgl} belum terjadi.`);
      const ch = parseCh(it.isi);
      if (ch.error) throw fail(`Nilai "${String(it.isi).slice(0, 20)}" pada ${tgl} ${ch.error}.`);
      const key = `${tgl}|${it.wilayah}`;
      isi.delete(key);
      hapus.delete(key);
      (ch.kosong ? hapus : isi).set(key, { tgl, wilayah: it.wilayah, mm: ch.mm ?? null, kode: ch.kode ?? null });
    }
    const cols = (map, key) => [...map.values()].map((v) => v[key]);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      if (isi.size) {
        await client.query(
          `INSERT INTO curah_hujan_harian (tgl, wilayah, mm, kode, updated_by)
           SELECT t.tgl, t.wilayah, t.mm, t.kode, $5 FROM unnest($1::date[], $2::text[], $3::numeric[], $4::text[]) AS t(tgl, wilayah, mm, kode)
           ON CONFLICT (tgl, wilayah) DO UPDATE SET mm = EXCLUDED.mm, kode = EXCLUDED.kode, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
          [cols(isi, 'tgl'), cols(isi, 'wilayah'), cols(isi, 'mm'), cols(isi, 'kode'), req.user.id]
        );
      }
      if (hapus.size) {
        await client.query(
          `DELETE FROM curah_hujan_harian c USING unnest($1::date[], $2::text[]) AS t(tgl, wilayah) WHERE c.tgl = t.tgl AND c.wilayah = t.wilayah`,
          [cols(hapus, 'tgl'), cols(hapus, 'wilayah')]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    const tanggal = items.map((i) => i.tgl).sort();
    await auditLog(req, 'prakicu.ch_save', { awal: tanggal[0], akhir: tanggal.at(-1), disimpan: isi.size, dihapus: hapus.size });
    res.json({ status: 'ok', disimpan: isi.size, dihapus: hapus.size });
  } catch (err) {
    handleRouteError(res, err, 'Gagal menyimpan curah hujan');
  }
});

module.exports = router;
