// Informasi Cuaca Kawasan Gunung Lewotobi Laki-Laki (2026-12-18).
// Satu record per terbitan (pemutakhiran 1–3 jam). Self QC: simpan = QC PASS. Output PDF A4 1 halaman.
const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { recordActivity } = require('../utils/productActivity');
const { requireDate, handleRouteError } = require('../utils/security');
const { generateLewotobiPDF, generateLewotobiPreview } = require('../services/pdfService');
const { getConfig, DEFAULT_PRODUCT_SETTINGS } = require('../services/dashboardProductsService');
const dispatchTracker = require('../services/sosmedDispatchTracker');
const { INTENSITAS, KETERANGAN_LEVEL, DAMPAK, ARAH, KECEPATAN, MAP_VOLCANO, MAP_BBOX } = require('../config/lewotobi');
const { loadLayer, normalizeName, featureBbox, bboxIntersects } = require('../utils/geoData');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'lewotobi');
const PDF_DIR = path.join(__dirname, '..', 'uploads', 'pdfs');
const MAX_RADAR_BYTES = 3 * 1024 * 1024;
const MAX_BASE_BYTES = 4 * 1024 * 1024;
const ANNOTATION_COLORS = ['#DD101A', '#FFFFFF', '#182168', '#F36821'];
const JAM_RE = /^([01]\d|2[0-3])\.([0-5]\d)$/;
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

let tableReady = null;
async function tableExists() {
  if (tableReady === true) return true;
  const { rows } = await pool.query("SELECT to_regclass('database_lewotobi') IS NOT NULL AS ok");
  tableReady = rows[0]?.ok === true ? true : null;
  return rows[0]?.ok === true;
}

function badRequest(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

async function ensureTable() {
  if (!(await tableExists())) {
    throw badRequest('Tabel Info Cuaca Lewotobi belum ada. Jalankan migration 034 (npm run db:migrate) terlebih dahulu.', 409);
  }
}

function settings() {
  const s = getConfig().productSettings?.lewotobi || {};
  const d = DEFAULT_PRODUCT_SETTINGS.lewotobi;
  const list = (v, fb) => (Array.isArray(v) && v.length ? v : fb);
  return {
    kecamatanGroups: list(s.kecamatanGroups, d.kecamatanGroups),
    mapKecamatanKab: list(s.mapKecamatanKab, d.mapKecamatanKab),
    nearest: list(s.nearest, d.nearest),
    normalDefault: list(s.normalDefault, d.normalDefault),
    rekomendasiNormal: list(s.rekomendasiNormal, d.rekomendasiNormal),
    rekomendasiPd: list(s.rekomendasiPd, d.rekomendasiPd),
  };
}

/** Tanggal + jam 'HH.MM' + durasi → { tgl, jam } berakhir (bisa melewati tengah malam). */
function computeEnd(tgl, jam, durasi) {
  const [h, m] = jam.split('.').map(Number);
  const d = new Date(`${tgl}T00:00:00Z`);
  d.setUTCMinutes(h * 60 + m + durasi * 60);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    tgl: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    jam: `${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())}`,
  };
}

const dmy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const longDate = (iso) => (iso ? `${Number(iso.slice(8, 10))} ${BULAN[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : '');

/** Teks polos: buang tag & karakter kontrol, batasi panjang. */
function plain(v, max = 4000) {
  return String(v ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, max);
}
function plainList(v, maxItems = 10, maxLen = 1000) {
  return (Array.isArray(v) ? v : []).map((x) => plain(x, maxLen)).filter(Boolean).slice(0, maxItems);
}

const clampNum = (v, min, max, def) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/**
 * State peta interaktif (untuk edit ulang). Koordinat dalam satuan proyeksi peta (bujur·cos φ, −lintang).
 * basePath tidak diterima dari client; diisi server saat menyimpan layer bawah.
 */
function normalizeMap(m) {
  if (!m || typeof m !== 'object') return null;
  const view = m.view && typeof m.view === 'object' ? m.view : {};
  const base = m.base && typeof m.base === 'object' ? m.base : {};
  const annotations = (Array.isArray(m.annotations) ? m.annotations : []).slice(0, 20).map((a) => ({
    type: a && a.type === 'rect' ? 'rect' : 'arrow',
    x1: clampNum(a?.x1, -1000, 1000, 0),
    y1: clampNum(a?.y1, -1000, 1000, 0),
    x2: clampNum(a?.x2, -1000, 1000, 0),
    y2: clampNum(a?.y2, -1000, 1000, 0),
    color: ANNOTATION_COLORS.includes(a?.color) ? a.color : '#DD101A',
  }));
  return {
    view: m.view && typeof m.view === 'object'
      ? { x: clampNum(view.x, -1000, 1000, 0), y: clampNum(view.y, -1000, 1000, 0), s: clampNum(view.s, 10, 100000, 600) }
      : null,
    base: m.base && typeof m.base === 'object'
      ? {
        x: clampNum(base.x, -1000, 1000, 0),
        y: clampNum(base.y, -1000, 1000, 0),
        w: clampNum(base.w, 0.001, 1000, 2),
        opacity: clampNum(base.opacity, 0, 1, 1),
      }
      : null,
    fillOpacity: clampNum(m.fillOpacity, 0, 1, 1),
    showMap: m.showMap !== false,
    // upload = gambar unggahan saja, overlay = peta di atas gambar, bawaan = peta portal saja (gambar tetap disimpan)
    tampilan: m.showMap === false ? 'upload' : m.tampilan === 'bawaan' ? 'bawaan' : 'overlay',
    showLabels: Boolean(m.showLabels),
    annotations,
    basePath: '',
  };
}

/**
 * Intensitas per kecamatan (opsional): { nama: WASPADA/SIAGA/AWAS }. Kecamatan tanpa entri memakai intensitas umum.
 * Bila hanya satu level yang terpakai, hasilnya terbitan satu level biasa (kecamatanLevel kosong).
 * intensitas & level terbitan = yang tertinggi, dipakai arsip dan kartu dashboard.
 */
function resolveLevels(input, kecamatan) {
  const base = INTENSITAS.find((x) => x.id === input.intensitas) || null;
  const raw = input.kecamatanLevel && typeof input.kecamatanLevel === 'object' ? input.kecamatanLevel : {};
  const pairs = kecamatan.map((k) => [k, INTENSITAS.find((x) => Object.hasOwn(raw, k) && x.level === raw[k]) || base]);
  if (!pairs.length || pairs.some(([, x]) => !x)) return { top: base, kecamatanLevel: {} };
  const used = INTENSITAS.filter((x) => pairs.some(([, p]) => p === x)); // urut Waspada → Awas
  return {
    top: used[used.length - 1],
    kecamatanLevel: used.length > 1 ? Object.fromEntries(pairs.map(([k, x]) => [k, x.level])) : {},
  };
}

/** Validasi & normalisasi payload form. Radar tidak termasuk (ditangani terpisah). */
function normalizePayload(p) {
  requireDate(p.tglId, 'tglId');
  const jamMulai = String(p.jamMulai || '').trim();
  if (!JAM_RE.test(jamMulai)) throw badRequest('Jam mulai harus berformat HH.MM (mis. 11.00)');
  const durasi = parseInt(p.durasiJam, 10);
  if (![1, 2, 3].includes(durasi)) throw badRequest('Durasi berlaku harus 1, 2, atau 3 jam');
  const mode = p.mode === 'PD' ? 'PD' : p.mode === 'NORMAL' ? 'NORMAL' : null;
  if (!mode) throw badRequest('Kondisi harus Normal atau Cuaca Buruk (PD)');
  const forecaster = plain(p.forecaster, 150);
  if (!forecaster) throw badRequest('Forecaster wajib diisi');

  const input = p.input && typeof p.input === 'object' ? p.input : {};
  const kecamatan = plainList(input.kecamatan, 60, 60);
  const narasi = plain(p.narasi, 3000);
  if (!narasi) throw badRequest('Narasi kondisi cuaca masih kosong');
  const rekomendasi = plainList(p.rekomendasi, 5, 1200);
  if (!rekomendasi.length) throw badRequest('Rekomendasi minimal 1 poin');

  if (mode === 'PD') {
    if (!INTENSITAS.some((x) => x.id === input.intensitas)) throw badRequest('Pilih intensitas hujan');
    if (!kecamatan.length) throw badRequest('Pilih minimal 1 kecamatan terdampak');
  }

  const levels = resolveLevels(input, mode === 'PD' ? kecamatan : []);
  const end = computeEnd(p.tglId, jamMulai, durasi);
  // input_json hanya menyimpan pilihan yang dikenal (untuk edit/recall), bukan objek bebas dari client.
  const safeInput = {
    kecamatan,
    rincian: plain(input.rincian, 500),
    cuacaA: plain(input.cuacaA, 40),
    cuacaB: plain(input.cuacaB, 40),
    cuacaText: plain(input.cuacaText, 120),
    intensitas: levels.top?.id || '',
    level: levels.top?.level || '',
    kecamatanLevel: levels.kecamatanLevel,
    petir: Boolean(input.petir),
    angin: Boolean(input.angin),
    arah: ARAH.includes(input.arah) ? input.arah : '',
    kecepatan: KECEPATAN.includes(input.kecepatan) ? input.kecepatan : '',
    dampak: plainList(input.dampak, 10, 60),
    dampakLokasiMode: input.dampakLokasiMode === 'custom' ? 'custom' : 'same',
    dampakKecamatan: plainList(input.dampakKecamatan, 60, 60),
    dampakRincian: plain(input.dampakRincian, 500),
    narasiManual: Boolean(input.narasiManual),
    dampakManual: Boolean(input.dampakManual),
    radarArrow: plain(input.radarArrow, 20),
    map: normalizeMap(input.map),
  };

  return {
    tglId: p.tglId,
    jamMulai,
    durasi,
    tglBerakhir: end.tgl,
    jamBerakhir: end.jam,
    mode,
    forecaster,
    narasi,
    dampak: mode === 'PD' ? plain(p.dampak, 1500) : '',
    rekomendasi,
    input: safeInput,
  };
}

/** Data URL PNG/JPEG → Buffer (validasi tipe & ukuran). */
function decodeImage(dataUrl, maxBytes, label) {
  const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
  if (!m) throw badRequest(`${label} harus berupa gambar PNG atau JPG`);
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) throw badRequest(`${label} kosong`);
  if (buf.length > maxBytes) throw badRequest(`${label} melebihi ${Math.round(maxBytes / 1024 / 1024)} MB`);
  return { buf, ext: m[1] === 'jpeg' ? 'jpg' : 'png' };
}
const decodeRadar = (dataUrl) => decodeImage(dataUrl, MAX_RADAR_BYTES, 'Gambar peta/radar');

async function lookupPerson(name) {
  if (!name) return { nip: '', ttd: '' };
  const u = await pool.query(
    `SELECT nip, ttd_path FROM admin_users
      WHERE UPPER(TRIM(COALESCE(display_name, username))) = UPPER(TRIM($1)) OR UPPER(TRIM(username)) = UPPER(TRIM($1))
      LIMIT 1`, [name]
  );
  if (u.rows[0] && (u.rows[0].nip || u.rows[0].ttd_path)) return { nip: u.rows[0].nip || '', ttd: u.rows[0].ttd_path || '' };
  const f = await pool.query('SELECT nip, ttd_path FROM forecasters WHERE UPPER(TRIM(name)) = UPPER(TRIM($1)) LIMIT 1', [name]);
  return { nip: f.rows[0]?.nip || '', ttd: f.rows[0]?.ttd_path || '' };
}

/** Data template PDF dari payload ter-normalisasi + gambar radar (data URL / path upload). */
async function buildPdfData(n, radarSrc) {
  const person = await lookupPerson(n.forecaster);
  return {
    mode: n.mode,
    periodeMulai: `${dmy(n.tglId)} Pukul ${n.jamMulai} WITA`,
    periodeAkhir: `${dmy(n.tglBerakhir)} Pukul ${n.jamBerakhir} WITA`,
    tanggalTtd: longDate(n.tglId),
    narasi: n.narasi,
    dampak: n.dampak,
    rekomendasi: n.rekomendasi,
    keterangan: KETERANGAN_LEVEL,
    radarSrc: radarSrc || '',
    forecaster: n.forecaster,
    forecasterNip: person.nip,
    forecasterTtd: person.ttd,
  };
}

function rowToNormalized(r) {
  const iso = (d) => (d instanceof Date
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    : String(d || '').slice(0, 10));
  return {
    tglId: iso(r.tgl_id),
    jamMulai: r.jam_mulai,
    durasi: r.durasi_jam,
    tglBerakhir: iso(r.tgl_berakhir),
    jamBerakhir: r.jam_berakhir,
    mode: r.mode,
    forecaster: r.forecaster || '',
    narasi: r.narasi || '',
    dampak: r.dampak || '',
    rekomendasi: Array.isArray(r.rekomendasi_json) ? r.rekomendasi_json : [],
    input: r.input_json || {},
  };
}

function mapRow(r) {
  const n = rowToNormalized(r);
  return {
    id: r.id,
    tglId: n.tglId,
    jamMulai: n.jamMulai,
    durasiJam: n.durasi,
    tglBerakhir: n.tglBerakhir,
    jamBerakhir: n.jamBerakhir,
    mode: n.mode,
    input: n.input,
    narasi: n.narasi,
    dampak: n.dampak,
    rekomendasi: n.rekomendasi,
    radarUrl: r.radar_path || '',
    baseUrl: n.input?.map?.basePath || '',
    forecaster: n.forecaster,
    statusQC: r.status_qc,
    pdfUrl: r.pdf_file_path ? `/api/lewotobi/${r.id}/pdf` : null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function pdfFileName(r) {
  const n = rowToNormalized(r);
  return `Info_Cuaca_Lewotobi_${n.tglId}_${n.jamMulai.replace('.', '')}_${r.id}.pdf`;
}

async function buildRowPdf(row) {
  if (!fs.existsSync(PDF_DIR)) fs.mkdirSync(PDF_DIR, { recursive: true });
  const fileName = pdfFileName(row);
  const outputPath = path.join(PDF_DIR, fileName);
  const data = await buildPdfData(rowToNormalized(row), row.radar_path);
  await generateLewotobiPDF(data, outputPath);
  const rel = `/uploads/pdfs/${fileName}`;
  await pool.query('UPDATE database_lewotobi SET pdf_file_path = $1 WHERE id = $2', [rel, row.id]);
  return { rel, fullPath: outputPath, fileName };
}

function safeUnlink(rel) {
  if (!rel || typeof rel !== 'string' || !rel.startsWith('/uploads/')) return;
  const full = path.join(__dirname, '..', rel.replace(/^\/+/, ''));
  try { if (fs.existsSync(full)) fs.unlinkSync(full); } catch { /* abaikan */ }
}

// GET /api/lewotobi/options — pilihan form + status tabel.
router.get('/options', requireAuth, async (req, res) => {
  try {
    res.json({
      ready: await tableExists(),
      settings: settings(),
      intensitas: INTENSITAS,
      keterangan: KETERANGAN_LEVEL,
      dampak: DAMPAK,
      arah: ARAH,
      kecepatan: KECEPATAN,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/lewotobi/list?tgl=YYYY-MM-DD — terbitan per tanggal (terbaru dulu).
router.get('/list', requireAuth, async (req, res) => {
  try {
    if (!(await tableExists())) return res.json({ ready: false, items: [] });
    const tgl = String(req.query.tgl || '');
    requireDate(tgl, 'tgl');
    const { rows } = await pool.query(
      'SELECT * FROM database_lewotobi WHERE tgl_id = $1 ORDER BY jam_mulai DESC, id DESC', [tgl]
    );
    res.json({ ready: true, items: rows.map(mapRow) });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/lewotobi/latest — terbitan terakhir (untuk Pemutakhiran).
router.get('/latest', requireAuth, async (req, res) => {
  try {
    if (!(await tableExists())) return res.json({ ready: false, item: null });
    const { rows } = await pool.query(
      'SELECT * FROM database_lewotobi ORDER BY tgl_id DESC, jam_mulai DESC, id DESC LIMIT 1'
    );
    res.json({ ready: true, item: rows[0] ? mapRow(rows[0]) : null });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/lewotobi/map — batas wilayah untuk peta interaktif: kab/kota sekitar (outline) +
// kecamatan hanya untuk kabupaten di settings.mapKecamatanKab. formName = nama di daftar form (pencocokan ejaan).
router.get('/map', requireAuth, (req, res) => {
  try {
    const st = settings();
    const kabSet = new Set(st.mapKecamatanKab.map(normalizeName));
    const formNames = new Map();
    st.kecamatanGroups.forEach((g) => (g.kecamatan || []).forEach((k) => formNames.set(normalizeName(k), k)));

    const kabLayer = loadLayer('ntt_kabkota');
    const kecLayer = loadLayer('ntt_kecamatan');
    // Kab/kota di sekitar area bawaan (± 1,5°) agar konteks tetap terlihat saat peta digeser.
    const around = [MAP_BBOX[0] - 1.5, MAP_BBOX[1] - 1.5, MAP_BBOX[2] + 1.5, MAP_BBOX[3] + 1.5];
    const kabupaten = kabLayer.features
      .filter((f) => bboxIntersects(featureBbox(f), around))
      .map((f) => ({
        type: 'Feature',
        properties: { name: f.properties.adm2_name, detail: kabSet.has(normalizeName(f.properties.adm2_name)) },
        geometry: f.geometry,
      }));
    const kecamatan = kecLayer.features
      .filter((f) => kabSet.has(normalizeName(f.properties.adm2_name)))
      .map((f) => ({
        type: 'Feature',
        properties: {
          name: f.properties.adm3_name,
          kab: f.properties.adm2_name,
          formName: formNames.get(normalizeName(f.properties.adm3_name)) || f.properties.adm3_name,
        },
        geometry: f.geometry,
      }));
    res.set('Cache-Control', 'private, max-age=300');
    res.json({
      bbox: MAP_BBOX,
      volcano: MAP_VOLCANO,
      kabupaten: { type: 'FeatureCollection', features: kabupaten },
      kecamatan: { type: 'FeatureCollection', features: kecamatan },
      kabupatenNtt: kabLayer.features.map((f) => f.properties.adm2_name).sort((a, b) => a.localeCompare(b)),
      attribution: 'Batas wilayah: BPS (HDX COD-AB)',
    });
  } catch (err) {
    handleRouteError(res, err, 'Gagal memuat data peta');
  }
});

// POST /api/lewotobi/preview — PNG halaman PDF dari isian form (tanpa menyimpan).
router.post('/preview', requireAuth, async (req, res) => {
  try {
    const p = req.body || {};
    const n = normalizePayload(p);
    let radarSrc = '';
    if (p.radarImage) {
      decodeRadar(p.radarImage);
      radarSrc = p.radarImage;
    } else if (p.id && (await tableExists())) {
      const { rows } = await pool.query('SELECT radar_path FROM database_lewotobi WHERE id = $1', [parseInt(p.id, 10) || 0]);
      radarSrc = rows[0]?.radar_path || '';
    }
    const image = await generateLewotobiPreview(await buildPdfData(n, radarSrc));
    res.json({ status: 'success', image });
  } catch (err) {
    handleRouteError(res, err, 'Gagal membuat preview');
  }
});

// GET /api/lewotobi/:id
router.get('/:id', requireAuth, async (req, res) => {
  try {
    await ensureTable();
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) throw badRequest('ID tidak valid');
    const { rows } = await pool.query('SELECT * FROM database_lewotobi WHERE id = $1', [id]);
    if (!rows.length) throw badRequest('Data tidak ditemukan', 404);
    res.json({ status: 'success', item: mapRow(rows[0]) });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// POST /api/lewotobi/save — insert/update, self QC (QC PASS), PDF dibuat langsung.
router.post('/save', requireAuth, async (req, res) => {
  try {
    await ensureTable();
    const p = req.body || {};
    const n = normalizePayload(p);
    const id = p.id ? parseInt(p.id, 10) : null;
    if (p.id && !Number.isInteger(id)) throw badRequest('ID tidak valid');

    let existing = null;
    if (id) {
      const { rows } = await pool.query('SELECT * FROM database_lewotobi WHERE id = $1', [id]);
      if (!rows.length) throw badRequest('Data yang diedit tidak ditemukan', 404);
      existing = rows[0];
    }
    const radar = p.radarImage ? decodeRadar(p.radarImage) : null;
    if (!radar && !existing?.radar_path) throw badRequest('Gambar peta/radar belum dibuat');

    // Layer bawah peta (screenshot radar / citra satelit) disimpan terpisah agar komposisi bisa diedit ulang.
    const oldBase = existing?.input_json?.map?.basePath || '';
    let basePath = '';
    if (p.baseImage && n.input.map) {
      const base = decodeImage(p.baseImage, MAX_BASE_BYTES, 'Layer bawah peta');
      if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const fileName = `base-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${base.ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, fileName), base.buf);
      basePath = `/uploads/lewotobi/${fileName}`;
    } else if (p.keepBase && oldBase) {
      basePath = oldBase;
    }
    if (n.input.map) n.input.map.basePath = basePath;

    const person = await lookupPerson(n.forecaster);
    const values = [
      n.tglId, n.jamMulai, n.durasi, n.tglBerakhir, n.jamBerakhir, n.mode, JSON.stringify(n.input),
      n.narasi, n.dampak, JSON.stringify(n.rekomendasi), n.forecaster, person.nip || null,
    ];
    let row;
    if (existing) {
      const { rows } = await pool.query(
        `UPDATE database_lewotobi SET tgl_id = $1, jam_mulai = $2, durasi_jam = $3, tgl_berakhir = $4, jam_berakhir = $5,
           mode = $6, input_json = $7, narasi = $8, dampak = $9, rekomendasi_json = $10, forecaster = $11, nip = $12,
           status_qc = 'QC PASS', updated_at = NOW()
         WHERE id = $13 RETURNING *`, [...values, id]
      );
      row = rows[0];
      // Isi berubah → kirim ulang ke sosmed, sama seperti simpan ulang Harian/Mingguan/Bandara.
      if (row.status_sosmed && !dispatchTracker.isActive('lewotobi', String(id))) {
        await pool.query('UPDATE database_lewotobi SET status_sosmed = NULL WHERE id = $1', [id]);
        row.status_sosmed = null;
      }
    } else {
      const { rows } = await pool.query(
        `INSERT INTO database_lewotobi (tgl_id, jam_mulai, durasi_jam, tgl_berakhir, jam_berakhir, mode, input_json,
           narasi, dampak, rekomendasi_json, forecaster, nip, status_qc)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'QC PASS') RETURNING *`, values
      );
      row = rows[0];
    }

    if (radar) {
      if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const fileName = `${row.id}-${Date.now()}.${radar.ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, fileName), radar.buf);
      const rel = `/uploads/lewotobi/${fileName}`;
      await pool.query('UPDATE database_lewotobi SET radar_path = $1 WHERE id = $2', [rel, row.id]);
      if (existing?.radar_path && existing.radar_path !== rel) safeUnlink(existing.radar_path);
      row.radar_path = rel;
    }

    if (oldBase && oldBase !== basePath) safeUnlink(oldBase);

    // Nama file PDF memuat jam: bila jam/tanggal diedit, file lama dihapus.
    if (existing?.pdf_file_path) safeUnlink(existing.pdf_file_path);
    let pdfError = null;
    try {
      const pdf = await buildRowPdf(row);
      row.pdf_file_path = pdf.rel;
    } catch (e) {
      console.error('[lewotobi] PDF gagal dibuat:', e.message);
      pdfError = 'Data tersimpan, tetapi PDF gagal dibuat. Coba unduh ulang dari arsip.';
      await pool.query('UPDATE database_lewotobi SET pdf_file_path = NULL WHERE id = $1', [row.id]);
      row.pdf_file_path = null;
    }

    const label = `${n.jamMulai}–${n.jamBerakhir} WITA (${n.mode === 'PD' ? `PD ${n.input.level}` : 'Normal'})`;
    await auditLog(req, 'lewotobi.save', { id: row.id, tglId: n.tglId, jamMulai: n.jamMulai, mode: n.mode });
    await recordActivity(req, {
      type: 'lewotobi', row, activity: existing ? 'update' : 'create',
      description: existing ? `Info cuaca ${label} diperbarui` : `Info cuaca ${label} diterbitkan`,
      details: { mode: n.mode, jamMulai: n.jamMulai, durasi: n.durasi },
    });

    res.json({ status: 'success', message: `Info Cuaca Lewotobi ${label} tersimpan (QC PASS)`, item: mapRow(row), pdfError });
  } catch (err) {
    handleRouteError(res, err, 'Gagal menyimpan Info Cuaca Lewotobi');
  }
});

// GET /api/lewotobi/:id/pdf — unduh; dibuat ulang bila file hilang.
router.get('/:id/pdf', requireAuth, async (req, res) => {
  try {
    await ensureTable();
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) throw badRequest('ID tidak valid');
    const { rows } = await pool.query('SELECT * FROM database_lewotobi WHERE id = $1', [id]);
    if (!rows.length) throw badRequest('Data tidak ditemukan', 404);
    const row = rows[0];
    let full = row.pdf_file_path ? path.join(__dirname, '..', row.pdf_file_path.replace(/^\/+/, '')) : '';
    if (!full || !fs.existsSync(full)) full = (await buildRowPdf(row)).fullPath;
    res.download(full, path.basename(full));
  } catch (err) {
    handleRouteError(res, err, 'Gagal mengunduh PDF');
  }
});

// DELETE /api/lewotobi/:id
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    await ensureTable();
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) throw badRequest('ID tidak valid');
    const { rows } = await pool.query('DELETE FROM database_lewotobi WHERE id = $1 RETURNING *', [id]);
    if (!rows.length) throw badRequest('Data tidak ditemukan', 404);
    safeUnlink(rows[0].pdf_file_path);
    safeUnlink(rows[0].radar_path);
    safeUnlink(rows[0].input_json?.map?.basePath);
    await auditLog(req, 'lewotobi.delete', { id });
    await recordActivity(req, { type: 'lewotobi', key: id, activity: 'delete', description: 'Info cuaca dihapus' });
    res.json({ status: 'success', message: 'Info Cuaca Lewotobi dihapus' });
  } catch (err) {
    handleRouteError(res, err);
  }
});

module.exports = router;
module.exports.tableExists = tableExists;
