/** CLIMAT: impor data BMKGSoft, koreksi, sandi bulanan, data normal, dan petugas. Semua hitungan di utils/climat.js. */
const router = require('express').Router();
const multer = require('multer');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { handleRouteError } = require('../utils/security');
const { parseCsv } = require('../utils/prakicuParser');
const { readXlsx } = require('../utils/simpleXlsxReader');
const { STASIUN, PARAM_HARIAN, PARAM_BULANAN, bacaSinop, jumlahHari } = require('../utils/climat');
const svc = require('../services/climatService');

const { fail } = svc;
const BULAN = ':bulan(\\d{4}-\\d{2})';
const HARIAN = new Map(PARAM_HARIAN.map((x) => [x.id, x]));
const BULANAN = new Map(PARAM_BULANAN.map((x) => [x.id, x]));
const TAHUN_MIN = 1950;

const bulanIni = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 7);

function readBulan(value) {
  const bulan = String(value || '');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bulan) || bulan < `${TAHUN_MIN}-01`) throw fail('Bulan wajib berformat YYYY-MM.');
  if (bulan > bulanIni()) throw fail('Bulan ini belum berjalan.');
  return bulan;
}

function readAngka(param, value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < param.min || value > param.max) {
    throw fail(`${param.nama} harus angka ${param.min} sampai ${param.max} ${param.satuan}.`);
  }
  return Math.round(value * 1000) / 1000;
}

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

function readKoreksi(input, bulan) {
  if (input === undefined) return {};
  if (!isObject(input)) throw fail('Koreksi harian tidak valid.');
  const hasil = {};
  for (const [tgl, row] of Object.entries(input)) {
    if (tgl.slice(0, 8) !== `${bulan}-` || !/^\d{2}$/.test(tgl.slice(8)) || +tgl.slice(8) < 1 || +tgl.slice(8) > jumlahHari(bulan) || !isObject(row)) throw fail('Tanggal koreksi tidak valid.');
    const isi = {};
    for (const [id, v] of Object.entries(row)) {
      if (id === 'ts' && (v === null || typeof v === 'boolean')) isi.ts = v;
      else if (HARIAN.has(id)) isi[id] = v === null ? null : readAngka(HARIAN.get(id), v);
      else throw fail('Parameter koreksi tidak dikenal.');
    }
    if (Object.keys(isi).length) hasil[tgl] = isi;
  }
  return hasil;
}

function readKoreksiBulanan(input) {
  if (input === undefined) return {};
  if (!isObject(input)) throw fail('Koreksi bulanan tidak valid.');
  const hasil = {};
  for (const [id, v] of Object.entries(input)) {
    if (!BULANAN.has(id)) throw fail('Parameter koreksi tidak dikenal.');
    hasil[id] = v === null ? null : readAngka(BULANAN.get(id), v);
  }
  return hasil;
}

function readOpsi(input = {}) {
  if (!isObject(input)) throw fail('Pilihan laporan tidak valid.');
  const opsi = { tulisSemua: input.tulisSemua === true };
  if (input.normalAwal || input.normalAkhir) {
    const [awal, akhir] = [Number(input.normalAwal), Number(input.normalAkhir)];
    if (!Number.isInteger(awal) || !Number.isInteger(akhir) || awal < TAHUN_MIN || akhir > Number(bulanIni().slice(0, 4))) throw fail('Tahun periode normal tidak valid.');
    if (![10, 20, 30].includes(akhir - awal + 1)) throw fail('Periode normal harus 10, 20, atau 30 tahun.');
    Object.assign(opsi, { normalAwal: awal, normalAkhir: akhir });
  }
  return opsi;
}

const readIsi = (body, bulan) => ({ koreksi: readKoreksi(body.koreksi, bulan), koreksiBulanan: readKoreksiBulanan(body.koreksiBulanan), opsi: readOpsi(body.opsi) });

const route = (pesan, fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err.code === 'VERSI') return res.status(409).json({ status: 'error', code: 'VERSI', error: err.message });
    handleRouteError(res, err, pesan);
  }
};
const butuh = (uji) => async (req, res, next) => {
  try {
    await uji(req);
    next();
  } catch (err) {
    handleRouteError(res, err);
  }
};
const needEdit = butuh(async (req) => {
  if (!(await svc.getAkses(req.user.id)).canEdit) throw fail('Hanya petugas CLIMAT yang dipilih admin yang bisa mengisi.', 403);
});
const needAdmin = butuh(async (req) => {
  if (!(await svc.getAkses(req.user.id)).isAdmin) throw fail('Hanya admin yang bisa mengatur petugas CLIMAT.', 403);
});

const terimaBerkas = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 4 },
  fileFilter: (req, file, cb) => (/\.(csv|txt|xlsx)$/i.test(file.originalname) ? cb(null, true) : cb(fail('Berkas harus .csv atau .xlsx dari BMKGSoft.'))),
}).array('files', 4);
const upload = (req, res, next) => terimaBerkas(req, res, (err) => {
  if (!err) return next();
  if (err.code === 'LIMIT_FILE_SIZE') return handleRouteError(res, fail('Ukuran berkas maksimal 10 MB.'));
  if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') return handleRouteError(res, fail('Maksimal 4 berkas sekaligus.'));
  return handleRouteError(res, err.statusCode ? err : fail('Berkas tidak bisa diterima.'));
});

router.use(requireAuth);

router.get('/options', route('Gagal memuat CLIMAT', async (req, res) => {
  const ready = await svc.isReady();
  const akses = await svc.getAkses(req.user.id);
  res.json({
    ready, ...akses, bulanIni: bulanIni(), stasiun: STASIUN, harian: PARAM_HARIAN, bulanan: PARAM_BULANAN,
    petugas: ready ? await svc.listPetugas() : [],
  });
}));

router.use(butuh(async () => {
  if (!(await svc.isReady())) throw fail('Tabel CLIMAT belum ada. Admin perlu menjalankan migration 043.', 409);
}));

// ── Petugas ─────────────────────────────────────────────────
router.get('/petugas', needAdmin, route('Gagal memuat petugas', async (req, res) => {
  res.json({ items: await svc.listCalonPetugas() });
}));

// PUT { ids: [] } — mengganti seluruh daftar
router.put('/petugas', needAdmin, route('Gagal menyimpan petugas', async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length > 50 || !ids.every((x) => Number.isInteger(x) && x > 0)) throw fail('Daftar petugas tidak valid.');
  const unik = [...new Set(ids)];
  await svc.setPetugas(unik, req.user.id);
  await auditLog(req, 'climat.petugas_update', { ids: unik });
  res.json({ status: 'ok', petugas: await svc.listPetugas() });
}));

// ── Nilai per tahun (data normal) ───────────────────────────
router.get('/nilai', route('Gagal memuat data normal', async (req, res) => {
  const bulan = Number(req.query.bulan);
  if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12) throw fail('Bulan wajib 1 sampai 12.');
  res.json({ items: await svc.listNilai(bulan) });
}));

// PUT { items: [{ tahun, bulan, po, … }] } — semua kolom kosong menghapus baris
router.put('/nilai', needEdit, route('Gagal menyimpan data normal', async (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items) || !items.length || items.length > 1000) throw fail('Tidak ada nilai yang disimpan.');
  const bersih = new Map();
  for (const it of items) {
    if (!isObject(it) || !Number.isInteger(it.tahun) || it.tahun < TAHUN_MIN || it.tahun > Number(bulanIni().slice(0, 4))) throw fail('Tahun tidak valid.');
    if (!Number.isInteger(it.bulan) || it.bulan < 1 || it.bulan > 12) throw fail('Bulan tidak valid.');
    const baris = { tahun: it.tahun, bulan: it.bulan };
    for (const [id, param] of BULANAN) baris[id] = it[id] === null || it[id] === undefined ? null : readAngka(param, it[id]);
    bersih.set(`${it.tahun}-${it.bulan}`, baris);
  }
  const { dihapus } = await svc.simpanNilai([...bersih.values()], req.user.id);
  await auditLog(req, 'climat.nilai_save', { tahun: [...bersih.values()].map((x) => x.tahun), dihapus });
  res.json({ status: 'ok', disimpan: bersih.size - dihapus, dihapus });
}));

// ── Laporan bulanan ─────────────────────────────────────────
async function kirimLaporan(res, bulan, tambahan = {}) {
  const lap = await svc.bukaLaporan(bulan);
  const { koreksi, koreksiBulanan, opsi, versi, updatedBy, updatedAt } = lap;
  res.json({ bulan, koreksi, koreksiBulanan, opsi, versi, updatedBy, updatedAt, hasil: await svc.hitung(bulan, lap), ...tambahan });
}

router.get(`/${BULAN}`, route('Gagal memuat laporan CLIMAT', async (req, res) => {
  await kirimLaporan(res, readBulan(req.params.bulan));
}));

// POST { koreksi, koreksiBulanan, opsi } — hitung ulang tanpa menyimpan
router.post(`/${BULAN}/hitung`, route('Gagal menghitung CLIMAT', async (req, res) => {
  const bulan = readBulan(req.params.bulan);
  const lap = await svc.bukaLaporan(bulan);
  res.json({ hasil: await svc.hitung(bulan, { ...lap, ...readIsi(req.body, bulan) }) });
}));

// PUT { versi, koreksi, koreksiBulanan, opsi }
router.put(`/${BULAN}`, needEdit, route('Gagal menyimpan CLIMAT', async (req, res) => {
  const bulan = readBulan(req.params.bulan);
  const isi = readIsi(req.body, bulan);
  await svc.simpanLaporan(bulan, req.user, Number(req.body.versi), () => isi);
  await auditLog(req, 'climat.save', { bulan, hariDikoreksi: Object.keys(isi.koreksi).length, bulananDikoreksi: Object.keys(isi.koreksiBulanan) });
  await kirimLaporan(res, bulan);
}));

function bacaBerkas(file, bulan) {
  try {
    const lembar = /\.xlsx$/i.test(file.originalname) ? readXlsx(file.buffer) : [{ rows: parseCsv(file.buffer.toString('utf8')) }];
    const isi = lembar.find((l) => l.rows.slice(0, 10).some((r) => r.some((c) => String(c).trim().toLowerCase() === 'timestamp'))) || lembar[0];
    return bacaSinop(isi?.rows || [], bulan);
  } catch (err) {
    throw fail(`${file.originalname}: ${err.message}`);
  }
}

// POST multipart files[1..4] + versi — data per jam digabung dengan yang sudah ada; jam yang sama diganti
router.post(`/${BULAN}/unggah`, needEdit, upload, route('Gagal membaca berkas BMKGSoft', async (req, res) => {
  const bulan = readBulan(req.params.bulan);
  if (!req.files?.length) throw fail('Pilih berkas BMKGSoft.');
  const jam = {};
  let diluar = 0;
  for (const file of req.files) {
    const hasil = bacaBerkas(file, bulan);
    Object.assign(jam, hasil.jam);
    diluar += hasil.diluar;
  }
  const masuk = Object.keys(jam).length;
  if (!masuk) throw fail('Tidak ada data untuk bulan ini di berkas. Periksa bulan yang dipilih.');
  let diganti = 0;
  await svc.simpanLaporan(bulan, req.user, Number(req.body.versi), (lama) => {
    const sama = (a, b) => Object.keys({ ...a, ...b }).every((k) => a[k] === b[k]);
    diganti = Object.keys(jam).filter((k) => lama.jam[k] && !sama(lama.jam[k], jam[k])).length;
    return { jam: { ...lama.jam, ...jam } };
  });
  await auditLog(req, 'climat.import', { bulan, jam: masuk, diganti });
  await kirimLaporan(res, bulan, { unggah: { masuk, diganti, diluar } });
}));

module.exports = router;
