/** Prakicu Verifikator: akses DB, pembacaan gambar (Gemini), dan data laporan. */
const axios = require('axios');
const pool = require('../db');
const { WILAYAH, CUACA } = require('../config/prakicu');
const { buildVerifikasi } = require('../utils/prakicuVerification');
const { parseTanggal, parseGeminiPrakicu } = require('../utils/prakicuParser');

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

let ready = false;
/** true bila migration 039 sudah dijalankan. */
async function isReady() {
  if (!ready) {
    const { rows } = await pool.query("SELECT to_regclass('public.prakicu_harian') IS NOT NULL AND to_regclass('public.curah_hujan_harian') IS NOT NULL AS ok");
    ready = rows[0].ok;
  }
  return ready;
}

/** Admin, superadmin, atau Ketua Tim Forecaster. Dibaca dari DB, jadi pergantian katim langsung berlaku. */
async function canManage(userId) {
  const { rows } = await pool.query(
    `SELECT 1 FROM admin_users
      WHERE id = $1 AND (team_role = 'KETUA_TIM_FCT' OR role IN ('admin', 'superadmin') OR roles && ARRAY['admin', 'superadmin']::TEXT[])`,
    [userId]
  );
  return rows.length > 0;
}

const monthRange = (month) => {
  const [y, m] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${String(days).padStart(2, '0')}`, days };
};

async function listPrakicu(start, end) {
  const { rows } = await pool.query(
    `SELECT to_char(p.tgl, 'YYYY-MM-DD') AS tgl, p.forecaster_id AS "forecasterId",
            COALESCE(u.display_name, p.forecaster_name) AS forecaster, p.data, p.source, p.updated_at AS "updatedAt"
       FROM prakicu_harian p LEFT JOIN admin_users u ON u.id = p.forecaster_id
      WHERE p.tgl BETWEEN $1 AND $2 ORDER BY p.tgl`,
    [start, end]
  );
  return rows;
}

async function listCh(start, end) {
  const { rows } = await pool.query(
    `SELECT to_char(tgl, 'YYYY-MM-DD') AS tgl, wilayah, mm::float8 AS mm, kode FROM curah_hujan_harian WHERE tgl BETWEEN $1 AND $2`,
    [start, end]
  );
  return rows;
}
/** Isi sel CH seperti yang diketik: "2.4", "0", "TTU". */
const isiCh = (c) => c.kode ?? String(c.mm);

const todayWita = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

/** Rekap satu bulan + tanggal yang belum lengkap (hanya sampai kemarin) + isi prakiraan & CH untuk rincian per tanggal. */
async function getVerifikasi(month) {
  const { start, end, days } = monthRange(month);
  const [prakicu, ch] = await Promise.all([listPrakicu(start, end), listCh(start, end)]);
  const adaPrakicu = new Set(prakicu.map((p) => p.tgl));
  const adaCh = new Set(ch.map((c) => c.tgl));
  const today = todayWita();
  const tanggal = Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`).filter((t) => t < today);
  const chMap = {};
  for (const c of ch) (chMap[c.tgl] ||= {})[c.wilayah] = isiCh(c);
  return {
    month,
    hariLewat: tanggal.length,
    tanpaPrakicu: tanggal.filter((t) => !adaPrakicu.has(t)),
    tanpaCh: tanggal.filter((t) => !adaCh.has(t)),
    ...buildVerifikasi(prakicu, ch),
    prakiraan: Object.fromEntries(prakicu.map((p) => [p.tgl, p.data])),
    ch: chMap,
  };
}

// Gemini hanya membaca teks. Ikon cuaca dikenali di browser (client/src/utils/prakicuIkon.js), karena Gemini sering keliru membacanya.
const PROMPT = `Anda membaca satu infografis "Prakiraan Cuaca Nusa Tenggara Timur" dari BMKG.
- "tanggal": tanggal di bawah judul, format YYYY-MM-DD.
- "forecaster": nama setelah "Forecaster :", atau string kosong bila tidak ada.
- "lokasi": semua nama pada kolom LOKASI, satu per baris tabel, berurutan dari atas ke bawah. Jangan melewatkan atau menambah baris.`;
const GAMBAR_SCHEMA = {
  type: 'OBJECT',
  properties: { tanggal: { type: 'STRING' }, forecaster: { type: 'STRING' }, lokasi: { type: 'ARRAY', items: { type: 'STRING' } } },
  required: ['tanggal', 'forecaster', 'lokasi'],
};

const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });

async function readImageText(file, apiKey) {
  let text;
  try {
    const { data } = await axios.post(
      GEMINI_URL,
      {
        contents: [{ parts: [{ inline_data: { data: file.buffer.toString('base64'), mime_type: file.mimetype } }, { text: PROMPT }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: GAMBAR_SCHEMA },
      },
      { headers: { 'x-goog-api-key': apiKey }, timeout: 90000 }
    );
    text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  } catch (err) {
    console.error('[prakicu] Gemini:', err.response?.status || err.message);
    throw fail(err.response?.status === 429 ? 'Kuota pembaca gambar sedang habis. Coba lagi nanti, pakai JSON, atau isi manual.' : 'Pembaca gambar tidak merespons. Coba lagi, pakai JSON, atau isi manual.', 502);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw fail('Hasil baca gambar tidak lengkap. Coba lagi atau isi manual.', 422);
  }
}

/**
 * @param {Array<{ buffer: Buffer, mimetype: string }>} files
 * @param {string[][][]} ikon per gambar, per baris: cuaca [Pagi, Siang, Malam, Dini Hari] hasil pengenalan di browser
 */
async function readPrakicuImages(files, ikon) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw fail('Pembaca gambar belum diatur di server. Pakai JSON atau isi manual.', 503);
  const teks = await Promise.all(files.map((f) => readImageText(f, apiKey)));
  const tanggal = [...new Set(teks.map((t) => t.tanggal).filter(Boolean))];
  if (tanggal.length > 1) throw fail(`Tanggal kedua gambar berbeda (${tanggal.join(' dan ')}). Pilih gambar untuk tanggal yang sama.`, 422);

  const masalah = [];
  const lokasi = teks.flatMap((t, n) => {
    const nama = Array.isArray(t.lokasi) ? t.lokasi : [];
    const baris = Array.isArray(ikon?.[n]) ? ikon[n] : [];
    // Jumlah baris harus sama; bila tidak, ikon bisa masuk ke lokasi yang salah.
    if (!nama.length || baris.length !== nama.length) {
      masalah.push(`Ikon pada gambar ${n + 1} tidak bisa dibaca karena tata letaknya berbeda dari template. Isi cuacanya manual.`);
      return [];
    }
    return nama.map((x, i) => {
      const cuaca = (p) => (CUACA.includes(baris[i]?.[p]) ? baris[i][p] : '');
      return { nama: x, pagi: cuaca(0), siang: cuaca(1), malam: cuaca(2), dini_hari: cuaca(3) };
    });
  });
  const forecaster = teks.map((t) => t.forecaster).find(Boolean) || '';
  if (!lokasi.length) return { tgl: parseTanggal(tanggal[0]), forecaster, data: {}, masalah };
  try {
    const hasil = parseGeminiPrakicu({ tanggal: tanggal[0] || '', forecaster, lokasi });
    return { ...hasil, masalah: [...masalah, ...hasil.masalah] };
  } catch (err) {
    throw fail(err.message, 422);
  }
}

const getKatim = async () => (await pool.query(
  `SELECT COALESCE(display_name, username) AS nama, nip FROM admin_users WHERE team_role = 'KETUA_TIM_FCT' ORDER BY id LIMIT 1`
)).rows[0] || null;

module.exports = { isReady, canManage, monthRange, listPrakicu, listCh, isiCh, todayWita, getVerifikasi, readPrakicuImages, getKatim, WILAYAH };
