// Siaran Pers: satu record per siaran pers (boleh beberapa per tanggal). Simpan = NEED QC.
// PDF dan DOCX selalu dibuat dari data tersimpan saat diunduh, jadi tidak ada berkas dokumen yang disimpan.
const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const pool = require('../db');
const requireAuth = require('../middleware/requireAuth');
const auditLog = require('../utils/auditLog');
const { recordActivity } = require('../utils/productActivity');
const { requireDate, handleRouteError, sanitizeHtml, flattenNarrative } = require('../utils/security');
const { plainText, periodeLabel, ROMAWI } = require('../utils/siaranPersText');
const { NTT_KABUPATEN } = require('../utils/infographicDataEnricher');
const { buatPdf, buatDocx } = require('../services/siaranPersDoc');
const { renderSlidesForRow } = require('../services/infographicRenderService');
const dispatchTracker = require('../services/sosmedDispatchTracker');
const { JENIS, TINGKAT, TTD_MODE, IKON, ISTILAH, DEFAULTS, LAYANAN } = require('../config/siaranPers');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'siaran-pers');
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function fail(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

async function tableExists() {
  const { rows } = await pool.query("SELECT to_regclass('database_siaran_pers') IS NOT NULL AS ok");
  return rows[0]?.ok === true;
}

async function ensureTable() {
  if (!(await tableExists())) {
    throw fail('Tabel Siaran Pers belum ada. Minta admin menjalankan migration 044 (npm run db:migrate).', 409);
  }
}

// ── Normalisasi isian ────────────────────────────────────────────────────────
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;
const list = (v) => (Array.isArray(v) ? v : []);
const text = (v, max) => String(v ?? '').replace(/<[^>]*>/g, '').replace(CONTROL, '').replace(/\s+/g, ' ').trim().slice(0, max);
const isDate = (v) => {
  requireDate(v, 'Tanggal');
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw fail('Tanggal tidak valid');
  return v;
};

/** Poin HTML editor yang sudah disanitasi; poin tanpa teks dibuang. */
function richList(v, maxItems, maxLen = 5000) {
  return list(v).map((h) => {
    const html = flattenNarrative(sanitizeHtml(String(h ?? '').replace(CONTROL, '')));
    if (html.length > maxLen) throw fail(`Satu poin terlalu panjang (maks. ${maxLen} karakter). Pecah menjadi beberapa poin.`);
    return html;
  }).filter((h) => plainText(h)).slice(0, maxItems);
}

function normalizePayload(p, { draft = false } = {}) {
  const src = p.isi && typeof p.isi === 'object' ? p.isi : {};
  const tglId = isDate(p.tglId);
  const periodeMulai = isDate(p.periodeMulai);
  const periodeAkhir = isDate(p.periodeAkhir);
  if (periodeAkhir < periodeMulai) throw fail('Tanggal akhir berlaku lebih awal dari tanggal mulai');

  const wilayah = {};
  NTT_KABUPATEN.forEach((kab) => {
    const id = src.wilayah && Object.hasOwn(src.wilayah, kab) ? src.wilayah[kab] : '';
    if (TINGKAT.some((t) => t.id === id)) wilayah[kab] = id;
  });

  const isi = {
    wilayahJudul: text(src.wilayahJudul, 200),
    nomorDepan: text(src.nomorDepan, 30).replace(/^\/+|\/+$/g, ''),
    nomorUrut: text(src.nomorUrut, 12),
    nomorUnit: text(src.nomorUnit, 20).replace(/^\/+|\/+$/g, ''),
    ttdMode: TTD_MODE.some((t) => t.id === src.ttdMode) ? src.ttdMode : 'tte',
    analisisJudul: text(src.analisisJudul, 120) || DEFAULTS.analisisJudul,
    analisis: richList(src.analisis, 12),
    faktor: list(src.faktor).map((f) => ({ nama: text(f?.nama, 60), ket: text(f?.ket, 160) })).filter((f) => f.nama).slice(0, 6),
    dampak: text(src.dampak, 300),
    pdJudul: text(src.pdJudul, 120) || DEFAULTS.pdJudul,
    wilayah,
    petir: Boolean(src.petir),
    angin: Boolean(src.angin),
    singkat: Boolean(src.singkat),
    pdManual: Boolean(src.pdManual),
    pdPoin: richList(src.pdPoin, 12),
    bagian: list(src.bagian).map((b) => ({
      judul: text(b?.judul, 120),
      posisi: b?.posisi === 'sebelum' ? 'sebelum' : 'sesudah',
      gaya: b?.gaya === 'butir' ? 'butir' : 'paragraf',
      isi: richList(b?.isi, 12),
    })).filter((b) => b.judul || b.isi.length).slice(0, 5),
    himbauanJudul: text(src.himbauanJudul, 120) || DEFAULTS.himbauanJudul,
    himbauan: list(src.himbauan).map((h) => ({
      html: richList([h?.html], 1)[0] || '',
      ringkas: text(h?.ringkas, 200),
      ikon: IKON.some((i) => i.id === h?.ikon) ? h.ikon : 'pantau',
    })).filter((h) => h.html).slice(0, 10),
    penutup: text(src.penutup, 500),
    glosarium: list(src.glosarium).map((g) => ({ istilah: text(g?.istilah, 60), arti: text(g?.arti, 300) }))
      .filter((g) => g.istilah && g.arti).slice(0, 8),
  };

  const judul = text(p.judul, 300);
  const forecaster = text(p.forecaster, 150);
  if (!draft) {
    if (!judul) throw fail('Judul wajib diisi');
    if (!forecaster) throw fail('Forecaster wajib dipilih');
    if (!isi.analisis.length) throw fail(`Bagian ${isi.analisisJudul} masih kosong`);
    const tanpaJudul = isi.bagian.findIndex((b) => !b.judul);
    if (tanpaJudul >= 0) throw fail(`Bagian tambahan ke-${tanpaJudul + 1} belum punya judul`);
  }
  const [tahun, bulan] = tglId.split('-').map(Number);
  return {
    tglId,
    jenis: JENIS.includes(p.jenis) ? p.jenis : JENIS[0],
    judul,
    periodeMulai,
    periodeAkhir,
    nomor: isi.nomorUrut ? [isi.nomorDepan, isi.nomorUrut, isi.nomorUnit, ROMAWI[bulan], tahun].filter(Boolean).join('/') : '',
    forecaster,
    isi,
  };
}

/** Gambar dari client: { data } = unggahan baru (data URL), { path } = gambar lama record ini. */
function parseGambar(g, allowedPaths) {
  const one = (x, label) => {
    if (!x) return null;
    if (x.data) {
      const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(String(x.data));
      if (!m) throw fail(`${label} harus berupa gambar PNG atau JPG`);
      const buf = Buffer.from(m[2], 'base64');
      const png = buf.length > 8 && buf.readUInt32BE(0) === 0x89504e47;
      const jpg = buf.length > 8 && buf[0] === 0xff && buf[1] === 0xd8;
      if (!png && !jpg) throw fail(`${label} harus berupa gambar PNG atau JPG`);
      if (buf.length > MAX_IMAGE_BYTES) throw fail(`${label} melebihi 3 MB`);
      return { buf, ext: png ? 'png' : 'jpg', data: x.data };
    }
    return allowedPaths.has(x.path) ? { path: x.path } : null;
  };
  const src = g && typeof g === 'object' ? g : {};
  const cover = one(src.cover, 'Foto cover');
  const citra = list(src.citra).slice(0, 2)
    .map((c, i) => ({ img: one(c, `Gambar analisis ${i + 1}`), judul: text(c?.judul, 80) })).filter((c) => c.img);
  return { cover, citra };
}

const gambarPaths = (isi) => [isi?.gambar?.cover, ...list(isi?.gambar?.citra).map((c) => c?.path)].filter(Boolean);

function simpanGambar(img, written) {
  if (!img) return '';
  if (img.path) return img.path;
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${img.ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), img.buf);
  written.push(`/uploads/siaran-pers/${name}`);
  return `/uploads/siaran-pers/${name}`;
}

function hapusGambar(paths) {
  paths.forEach((rel) => {
    if (!/^\/uploads\/siaran-pers\/[\w.-]+$/.test(rel || '')) return;
    fs.rm(path.join(UPLOAD_DIR, path.basename(rel)), { force: true }, () => {});
  });
}

// ── Baris DB ─────────────────────────────────────────────────────────────────
const SELECT = `SELECT *, to_char(tgl_id, 'YYYY-MM-DD') AS tgl, to_char(periode_mulai, 'YYYY-MM-DD') AS mulai,
  to_char(periode_akhir, 'YYYY-MM-DD') AS akhir FROM database_siaran_pers`;

const toNormalized = (r) => ({
  tglId: r.tgl, jenis: r.jenis, judul: r.judul, periodeMulai: r.mulai, periodeAkhir: r.akhir,
  nomor: r.nomor || '', forecaster: r.forecaster || '', isi: r.isi_json || {},
});

const mapRow = (r) => ({
  id: r.id, ...toNormalized(r), periode: periodeLabel(r.mulai, r.akhir), statusQC: r.status_qc,
  statusSosmed: r.status_sosmed || 'Belum Terkirim', updatedAt: r.updated_at,
});

async function findRow(idText) {
  await ensureTable();
  if (!/^\d{1,9}$/.test(String(idText))) throw fail('ID tidak valid');
  const { rows } = await pool.query(`${SELECT} WHERE id = $1`, [Number(idText)]);
  if (!rows.length) throw fail('Siaran pers tidak ditemukan', 404);
  return rows[0];
}

async function lookupNip(name) {
  const { rows } = await pool.query(
    `SELECT nip FROM admin_users WHERE UPPER(TRIM(COALESCE(display_name, username))) = UPPER(TRIM($1)) AND nip IS NOT NULL
     UNION ALL SELECT nip FROM forecasters WHERE UPPER(TRIM(name)) = UPPER(TRIM($1)) AND nip IS NOT NULL LIMIT 1`, [name]
  );
  return rows[0]?.nip || null;
}

const fileName = (n, ext) => {
  const judul = (n.judul || 'Draf').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
  return `${n.jenis.replace(' ', '_')}_${judul}_${n.tglId}.${ext}`;
};

function sendFile(res, buffer, name, type) {
  res.set({ 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' });
  res.send(buffer);
}

// ── Endpoint ─────────────────────────────────────────────────────────────────
router.use(requireAuth);

// GET /api/siaran-pers/options — pilihan dan teks bawaan form + status tabel.
router.get('/options', async (req, res) => {
  try {
    res.json({
      ready: await tableExists(), jenis: JENIS, tingkat: TINGKAT, ttdMode: TTD_MODE, ikon: IKON, istilah: ISTILAH,
      defaults: DEFAULTS, layanan: LAYANAN, kabupaten: NTT_KABUPATEN,
    });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/siaran-pers/list — 15 siaran pers terakhir untuk panel samping.
router.get('/list', async (req, res) => {
  try {
    if (!(await tableExists())) return res.json({ ready: false, items: [] });
    const { rows } = await pool.query(`${SELECT} ORDER BY tgl_id DESC, id DESC LIMIT 15`);
    return res.json({
      ready: true,
      items: rows.map(mapRow).map(({ isi, ...rest }) => rest), // eslint-disable-line no-unused-vars
    });
  } catch (err) {
    return handleRouteError(res, err);
  }
});

/** Baris sementara dari isian form (belum disimpan), gambar tetap berupa data URL. */
async function draftRow(body) {
  const n = normalizePayload(body || {}, { draft: true });
  const existing = body?.id && (await tableExists()) ? await findRow(body.id) : null;
  const g = parseGambar(body?.gambar, new Set(gambarPaths(existing?.isi_json)));
  n.isi.gambar = {
    cover: g.cover?.data || g.cover?.path || '',
    citra: g.citra.map((c) => ({ path: c.img.data || c.img.path, judul: c.judul })),
  };
  return n;
}

// POST /api/siaran-pers/preview — PDF dari isian form, tanpa menyimpan.
router.post('/preview', async (req, res) => {
  try {
    const n = await draftRow(req.body);
    res.set({ 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store' });
    res.send(await buatPdf(n));
  } catch (err) {
    handleRouteError(res, err, 'Gagal membuat preview dokumen');
  }
});

// POST /api/siaran-pers/preview-infographic — slide infografis dari isian form, tanpa menyimpan.
router.post('/preview-infographic', async (req, res) => {
  try {
    const n = await draftRow(req.body);
    const row = {
      id: 0, tgl_id: n.tglId, jenis: n.jenis, judul: n.judul, periode_mulai: n.periodeMulai, periode_akhir: n.periodeAkhir,
      nomor: n.nomor, isi_json: n.isi, forecaster: n.forecaster, status_qc: 'NEED QC',
    };
    const result = await renderSlidesForRow('siaran-pers', row, null, {
      baseUrl: `${req.protocol}://${req.get('host')}`, groupId: req.body?.groupId, theme: req.body?.theme,
    });
    res.json({ status: 'success', ...result });
  } catch (err) {
    if (err.status && !err.statusCode) err.statusCode = err.status;
    handleRouteError(res, err, 'Gagal merender preview infografis');
  }
});

// POST /api/siaran-pers/save — baru atau ubah; selalu kembali ke NEED QC.
router.post('/save', async (req, res) => {
  const written = [];
  try {
    await ensureTable();
    const n = normalizePayload(req.body || {});
    const existing = req.body.id ? await findRow(req.body.id) : null;
    if (existing && dispatchTracker.isActive('siaran-pers', String(existing.id))) {
      throw fail('Siaran pers sedang dikirim ke sosmed. Tunggu hingga selesai, lalu simpan lagi.', 409);
    }
    const oldPaths = gambarPaths(existing?.isi_json);
    const g = parseGambar(req.body.gambar, new Set(oldPaths));
    n.isi.gambar = {
      cover: simpanGambar(g.cover, written),
      citra: g.citra.map((c) => ({ path: simpanGambar(c.img, written), judul: c.judul })),
    };

    const values = [n.tglId, n.jenis, n.judul, n.periodeMulai, n.periodeAkhir, n.nomor || null, JSON.stringify(n.isi),
      n.forecaster, await lookupNip(n.forecaster)];
    const result = existing
      ? await pool.query(
        `UPDATE database_siaran_pers SET tgl_id = $1, jenis = $2, judul = $3, periode_mulai = $4, periode_akhir = $5, nomor = $6,
           isi_json = $7, forecaster = $8, nip = $9, status_qc = 'NEED QC', status_sosmed = NULL, updated_at = NOW()
         WHERE id = $10 RETURNING id`, [...values, existing.id])
      : await pool.query(
        `INSERT INTO database_siaran_pers (tgl_id, jenis, judul, periode_mulai, periode_akhir, nomor, isi_json, forecaster, nip)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`, values);
    if (!result.rowCount) throw fail('Siaran pers sudah dihapus pengguna lain', 404);
    written.length = 0; // gambar baru sudah dipakai record
    const keep = new Set(gambarPaths(n.isi));
    hapusGambar(oldPaths.filter((p) => !keep.has(p)));

    const row = await findRow(result.rows[0].id);
    await auditLog(req, 'siaran_pers.save', { id: row.id, tglId: n.tglId, judul: n.judul });
    const { tgl, mulai, akhir, ...snapshot } = row; // eslint-disable-line no-unused-vars
    await recordActivity(req, {
      type: 'siaran-pers', row: snapshot, activity: existing ? 'update' : 'create',
      description: existing ? 'Siaran pers diperbarui' : 'Siaran pers dibuat',
    });
    res.json({ status: 'success', message: 'Siaran pers tersimpan. Status: NEED QC', item: mapRow(row) });
  } catch (err) {
    hapusGambar(written);
    handleRouteError(res, err, 'Gagal menyimpan siaran pers');
  }
});

// GET /api/siaran-pers/:id
router.get('/:id', async (req, res) => {
  try {
    res.json({ status: 'success', item: mapRow(await findRow(req.params.id)) });
  } catch (err) {
    handleRouteError(res, err);
  }
});

// GET /api/siaran-pers/:id/pdf dan /docx — boleh sebelum QC PASS karena diperlukan untuk tanda tangan.
router.get('/:id/:format(pdf|docx)', async (req, res) => {
  try {
    const row = await findRow(req.params.id);
    const n = toNormalized(row);
    const pdf = req.params.format === 'pdf';
    // ?lihat=1: dibuka di tab browser dari Arsip, tidak dicatat sebagai unduhan.
    if (pdf && req.query.lihat === '1') {
      res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${fileName(n, 'pdf')}"`, 'Cache-Control': 'no-store' });
      return res.send(await buatPdf(n));
    }
    const buffer = pdf ? await buatPdf(n) : await buatDocx(n);
    await auditLog(req, 'siaran_pers.document', { id: row.id, format: req.params.format });
    await recordActivity(req, {
      type: 'siaran-pers', key: row.id, activity: 'download',
      description: `${req.params.format.toUpperCase()} diunduh`, details: { format: req.params.format },
    });
    return sendFile(res, buffer, fileName(n, req.params.format), pdf ? 'application/pdf' : DOCX_MIME);
  } catch (err) {
    return handleRouteError(res, err, 'Gagal membuat dokumen');
  }
});

async function hapusRecord(id) {
  const row = await findRow(id);
  await pool.query('DELETE FROM database_siaran_pers WHERE id = $1', [row.id]);
  hapusGambar(gambarPaths(row.isi_json));
  return row;
}

// DELETE /api/siaran-pers/:id
router.delete('/:id', async (req, res) => {
  try {
    const row = await hapusRecord(req.params.id);
    await auditLog(req, 'siaran_pers.delete', { id: row.id, tglId: row.tgl, judul: row.judul });
    await recordActivity(req, { type: 'siaran-pers', key: row.id, activity: 'delete', description: 'Siaran pers dihapus' });
    res.json({ status: 'success', message: 'Siaran pers dihapus' });
  } catch (err) {
    handleRouteError(res, err);
  }
});

module.exports = router;
module.exports.hapusRecord = hapusRecord;
