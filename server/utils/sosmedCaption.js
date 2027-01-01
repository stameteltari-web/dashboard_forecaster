/**
 * Caption sosmed & WhatsApp per produk.
 *
 * - Template caption diatur admin di Admin → Produk Dashboard (data_dashboard_products.json):
 *   productSettings[type].sosmedCaptions (array, min. 3), .waCaption (satu), .aiCaptionEnabled, .aiCaptionPrompt.
 * - Template memakai key {{nama_key}} yang diisi dari data form (lihat CAPTION_KEYS).
 * - Urutan: AI generate (Gemini) dulu; bila gagal/nonaktif → salah satu caption manual dipilih acak.
 */
const axios = require('axios');
const { enrichInfographicData } = require('./infographicDataEnricher');

const PRODUCT_LABELS = {
  harian: 'Peringatan Dini Cuaca 3 Harian NTT',
  mingguan: 'Prospek Cuaca Mingguan NTT',
  bandara: 'Prakiraan Cuaca Bandara El Tari Kupang',
  lewotobi: 'Peringatan Dini Cuaca Kawasan G. Lewotobi Laki-Laki',
  'siaran-pers': 'Siaran Pers Stasiun Meteorologi El Tari Kupang',
};

const COMMON_KEYS = [
  { key: 'produk', label: 'Nama produk', example: 'Peringatan Dini Cuaca 3 Harian NTT' },
  { key: 'tanggal', label: 'Tanggal produk', example: 'Minggu, 13 Desember 2026' },
  { key: 'forecaster', label: 'Forecaster on duty', example: 'Andi Wijaya, S.Tr' },
];

const CAPTION_KEYS = {
  harian: [
    ...COMMON_KEYS,
    { key: 'periode', label: 'Periode berlaku', example: '13 - 15 Desember 2026' },
    { key: 'ringkasan_peringatan', label: 'Wilayah peringatan per hari & level (beberapa baris)', example: 'Senin, 13 Desember 2026\n- Waspada: Kota Kupang dan TTS' },
    { key: 'dinamika', label: 'Poin dinamika atmosfer (daftar)', example: '• MJO aktif di kuadran 4' },
    { key: 'himbauan', label: 'Poin himbauan (daftar)', example: '• Waspadai genangan' },
  ],
  mingguan: [
    ...COMMON_KEYS,
    { key: 'periode', label: 'Periode berlaku', example: '13 - 19 Desember 2026' },
    { key: 'periode_1', label: 'Label periode 1', example: '13 - 16 Desember 2026' },
    { key: 'periode_2', label: 'Label periode 2', example: '17 - 19 Desember 2026' },
    { key: 'ringkasan_cuaca', label: 'Potensi cuaca per wilayah per periode (beberapa baris)', example: 'Periode 13 - 16 Desember 2026\n- P. Timor: Berpotensi Hujan Ringan – Sedang' },
    { key: 'dinamika', label: 'Poin dinamika atmosfer (daftar)', example: '• Suhu muka laut hangat' },
    { key: 'peringatan', label: 'Poin peringatan dini (daftar)', example: '• Waspada hujan lebat' },
  ],
  bandara: [
    ...COMMON_KEYS,
    { key: 'ringkasan_periode', label: 'Cuaca per periode Pagi/Siang/Malam/Dini Hari (beberapa baris)', example: 'Pagi (06-12): 24-30°C, Cerah Berawan, NOSIG' },
    { key: 'peringatan', label: 'Poin peringatan dini (daftar)', example: '• Waspada hujan disertai petir' },
  ],
  lewotobi: [
    ...COMMON_KEYS,
    { key: 'masa_berlaku', label: 'Masa berlaku (WITA)', example: 'Jumat, 18 Desember 2026 pukul 11.00 - 14.00 WITA' },
    { key: 'level', label: 'Level tertinggi', example: 'SIAGA' },
    { key: 'wilayah', label: 'Kecamatan per level & intensitas (beberapa baris)', example: '- SIAGA (Hujan Lebat – Sangat Lebat): Kec. Wulanggitang dan Kec. Ile Bura' },
    { key: 'narasi', label: 'Narasi kondisi cuaca', example: 'Berpotensi terjadi hujan sedang – lebat …' },
    { key: 'dampak', label: 'Potensi dampak', example: 'Banjir dan Jalan Licin di Kec. Wulanggitang' },
    { key: 'rekomendasi', label: 'Poin rekomendasi (daftar)', example: '• Menjauhi bantaran sungai' },
  ],
  'siaran-pers': [
    ...COMMON_KEYS,
    { key: 'judul', label: 'Judul', example: 'Potensi Cuaca Ekstrem di Wilayah Nusa Tenggara Timur' },
    { key: 'periode', label: 'Masa berlaku', example: '20 – 24 Desember 2026' },
    { key: 'nomor', label: 'Nomor surat', example: 'e.B/ME.02.04/098/KKOE/XII/2026' },
    { key: 'analisis', label: 'Paragraf pertama analisis', example: 'Berdasarkan analisis terkini …' },
    { key: 'wilayah', label: 'Wilayah per tingkat hujan (beberapa baris)', example: '- Hujan Sedang – Lebat: Kota Kupang dan TTS' },
    { key: 'peringatan', label: 'Poin peringatan dini (daftar)', example: '• Waspada potensi hujan …' },
    { key: 'himbauan', label: 'Poin himbauan (daftar)', example: '• Tetap tenang dan waspada' },
  ],
};

const DEFAULT_CAPTIONS = {
  harian: [
    '{{produk}}\nBerlaku {{periode}}\n\n{{ringkasan_peringatan}}\n\nHimbauan:\n{{himbauan}}\n\nInfo lengkap: www.bmkg.go.id | Aplikasi InfoBMKG\n#BMKG #CuacaNTT #PeringatanDini',
    'Sobat BMKG, berikut {{produk}} periode {{periode}}.\n\n{{ringkasan_peringatan}}\n\nTetap waspada dan pantau terus info cuaca terkini melalui aplikasi InfoBMKG.\n#BMKG #InfoBMKG #NTT',
    'Update peringatan dini cuaca NTT ({{periode}}):\n\n{{ringkasan_peringatan}}\n\n{{himbauan}}\n\n#BMKG #StametElTari #CuacaNTT',
  ],
  mingguan: [
    '{{produk}}\nPeriode {{periode}}\n\n{{ringkasan_cuaca}}\n\nPeringatan:\n{{peringatan}}\n\n#BMKG #CuacaNTT #ProspekMingguan',
    'Sobat BMKG, simak prospek cuaca sepekan ke depan di NTT ({{periode}}).\n\n{{ringkasan_cuaca}}\n\nPantau info terkini di aplikasi InfoBMKG.\n#BMKG #InfoBMKG #NTT',
    'Prospek cuaca mingguan NTT {{periode}}:\n\n{{ringkasan_cuaca}}\n\n{{peringatan}}\n\n#BMKG #StametElTari',
  ],
  bandara: [
    '{{produk}}\n{{tanggal}}\n\n{{ringkasan_periode}}\n\nPeringatan:\n{{peringatan}}\n\n#BMKG #BandaraElTari #CuacaPenerbangan',
    'Sobat BMKG, berikut prakiraan cuaca Bandara El Tari Kupang untuk {{tanggal}}.\n\n{{ringkasan_periode}}\n\nSelamat beraktivitas dan tetap utamakan keselamatan.\n#BMKG #ElTari #Kupang',
    'Cuaca Bandara El Tari, {{tanggal}}:\n\n{{ringkasan_periode}}\n\n{{peringatan}}\n\n#BMKG #StametElTari #Aviation',
  ],
  lewotobi: [
    '{{produk}}\nBerlaku {{masa_berlaku}}\n\n{{wilayah}}\n\nPotensi dampak: {{dampak}}\n\nRekomendasi:\n{{rekomendasi}}\n\nInfo lengkap: www.bmkg.go.id | Aplikasi InfoBMKG\n#BMKG #Lewotobi #PeringatanDini',
    'Sobat BMKG di sekitar G. Lewotobi Laki-Laki, waspadai potensi cuaca buruk {{masa_berlaku}}.\n\n{{wilayah}}\n\nPotensi dampak: {{dampak}}\n\nTetap pantau info cuaca terkini dan ikuti arahan Pemerintah Daerah setempat.\n#BMKG #InfoBMKG #FloresTimur',
    'Update cuaca Kawasan G. Lewotobi Laki-Laki ({{masa_berlaku}}):\n\n{{narasi}}\n\n{{wilayah}}\n\n{{rekomendasi}}\n\n#BMKG #StametElTari #Lewotobi',
  ],
  'siaran-pers': [
    'SIARAN PERS\n{{judul}}\nBerlaku {{periode}}\n\n{{wilayah}}\n\nHimbauan:\n{{himbauan}}\n\n#BMKG #InfoBMKG #CuacaNTT',
    'Sobat BMKG, simak {{judul}} periode {{periode}}.\n\n{{wilayah}}\n\nTetap tenang, waspada, dan pantau info cuaca terkini di aplikasi InfoBMKG.\n#BMKG #InfoBMKG #NTT',
    '{{judul}} ({{periode}})\n\n{{analisis}}\n\n{{wilayah}}\n\n#BMKG #StametElTari #CuacaNTT',
  ],
};

const DEFAULT_WA_CAPTION = {
  harian: '*{{produk}}*\nBerlaku {{periode}}\n\n{{ringkasan_peringatan}}\n\n*Himbauan:*\n{{himbauan}}\n\nForecaster: {{forecaster}}',
  mingguan: '*{{produk}}*\nPeriode {{periode}}\n\n{{ringkasan_cuaca}}\n\n*Peringatan:*\n{{peringatan}}\n\nForecaster: {{forecaster}}',
  bandara: '*{{produk}}*\n{{tanggal}}\n\n{{ringkasan_periode}}\n\n*Peringatan:*\n{{peringatan}}\n\nForecaster: {{forecaster}}',
  lewotobi: '*{{produk}}*\nBerlaku {{masa_berlaku}}\n\n{{wilayah}}\n\n*Potensi dampak:* {{dampak}}\n\n*Rekomendasi:*\n{{rekomendasi}}\n\nForecaster: {{forecaster}}',
  'siaran-pers': '*SIARAN PERS*\n*{{judul}}*\nBerlaku {{periode}}\n\n{{analisis}}\n\n*Peringatan Dini:*\n{{peringatan}}\n\n*Himbauan:*\n{{himbauan}}',
};

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function toIso(value) {
  if (!value) return '';
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(value).slice(0, 10);
}

function formatTanggal(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return iso || '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${HARI[d.getUTCDay()]}, ${+m[3]} ${BULAN[+m[2] - 1]} ${m[1]}`;
}

const joinDan = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} dan ${list[list.length - 1]}` : list[0] || '-');
const bullets = (list) => (Array.isArray(list) && list.length ? list.map((t) => `• ${t}`).join('\n') : '-');

/** Nilai semua key caption untuk satu baris data produk. */
function buildCaptionVars(type, row) {
  const c = enrichInfographicData(type, row) || {};
  const iso = toIso(row.tgl_id);
  const vars = {
    produk: PRODUCT_LABELS[type] || type,
    tanggal: c.tgl_label || formatTanggal(iso),
    forecaster: row.forecaster || c.forecaster || '-',
  };

  if (type === 'harian') {
    vars.periode = c.periode_label_title || '';
    const lines = [];
    (c.days || []).forEach((day) => {
      const active = (c.level_order || []).map((lv) => day.levels?.[lv]).filter((lv) => lv && lv.active);
      lines.push(`${day.hari ? `${day.hari}, ` : ''}${day.label}`);
      if (!active.length) lines.push('- Tidak ada peringatan dini');
      active.forEach((lv) => {
        const name = lv.label ? lv.label.charAt(0) + lv.label.slice(1).toLowerCase() : lv.id;
        lines.push(`- ${name}${lv.sublabel ? ` (${lv.sublabel})` : ''}: ${lv.text}`);
      });
      lines.push('');
    });
    vars.ringkasan_peringatan = lines.join('\n').trim();
    vars.dinamika = bullets(c.dinamika_list);
    vars.himbauan = bullets(c.himbauan_list);
  } else if (type === 'mingguan') {
    vars.periode = c.periode_label_title || '';
    vars.periode_1 = c.periods?.[0]?.label || '';
    vars.periode_2 = c.periods?.[1]?.label || '';
    const lines = [];
    (c.periods || []).forEach((p) => {
      lines.push(`Periode ${p.label}`);
      (p.islands || []).forEach((is) => {
        if (!is.has_data) return;
        lines.push(`- ${is.label}: ${is.cuaca || '-'}; ${is.potensi || ''}`.replace(/;\s*$/, ''));
      });
      lines.push('');
    });
    vars.ringkasan_cuaca = lines.join('\n').trim();
    vars.dinamika = bullets(c.dinamika_list);
    vars.peringatan = bullets(c.peringatan_list);
  } else if (type === 'bandara') {
    vars.ringkasan_periode = (c.periods || [])
      .filter((p) => !p.is_empty)
      .map((p) => {
        const label = p.label.charAt(0) + p.label.slice(1).toLowerCase();
        const parts = [p.suhu_text, p.cuaca_text, p.hujan_text].filter((x) => x && x !== '-');
        return `${label} (${p.jam}): ${parts.join(', ')}`;
      })
      .join('\n') || '-';
    vars.peringatan = bullets(c.peringatan_list);
  } else if (type === 'lewotobi') {
    vars.masa_berlaku = c.beda_hari
      ? `${c.tgl_label} pukul ${c.jam_mulai} s/d ${c.tgl_akhir_label} pukul ${c.jam_berakhir} WITA`
      : `${c.tgl_label} pukul ${c.jam_mulai} - ${c.jam_berakhir} WITA`;
    vars.level = c.level || '-';
    vars.wilayah = (c.level_groups || [])
      .map((g) => `- ${g.level} (Hujan ${g.intensitas_text}): ${joinDan(g.kecamatan.map((k) => `Kec. ${k}`))}`)
      .join('\n') || '-';
    vars.narasi = String(row.narasi || '').trim() || '-';
    vars.dampak = String(row.dampak || '').trim().replace(/\.$/, '') || '-';
    vars.rekomendasi = bullets(c.rekomendasi_list);
  } else if (type === 'siaran-pers') {
    vars.judul = [c.judul_title, c.wilayah_title].filter(Boolean).join(' ');
    vars.periode = c.periode_label;
    vars.nomor = c.nomor || '-';
    vars.analisis = c.analisis_list[0] || '-';
    vars.wilayah = c.tingkat.map((t) => `- Hujan ${t.label}: ${t.text}`).join('\n') || bullets(c.pd_list);
    vars.peringatan = bullets(c.pd_list);
    vars.himbauan = bullets(c.himbauan_list.map((h) => h.slide.text));
  }
  return vars;
}

/** Ganti {{key}} dengan nilainya. Key yang tidak dikenal dibiarkan apa adanya agar mudah terlihat. */
function fillCaption(template, vars) {
  return String(template || '')
    .replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (m, key) => (Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : m))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getCaptionSettings(type, productSettings = {}) {
  const s = productSettings[type] || {};
  const manual = (Array.isArray(s.sosmedCaptions) ? s.sosmedCaptions : []).map((t) => String(t || '').trim()).filter(Boolean);
  return {
    sosmedCaptions: manual.length ? manual : DEFAULT_CAPTIONS[type] || [],
    usingDefaultCaptions: !manual.length,
    waCaption: String(s.waCaption || '').trim() || DEFAULT_WA_CAPTION[type] || '',
    aiCaptionEnabled: s.aiCaptionEnabled !== false,
    aiCaptionPrompt: String(s.aiCaptionPrompt || '').trim(),
  };
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

async function generateAiCaption({ type, vars, examples, extraPrompt, timeoutMs = 25000 }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY belum diatur');
  const prompt = [
    'Anda adalah admin media sosial Stasiun Meteorologi Kelas I El Tari Kupang (BMKG).',
    `Tulis SATU caption Instagram/Facebook berbahasa Indonesia untuk produk "${vars.produk}".`,
    'Aturan:',
    '1. Gunakan HANYA fakta dari DATA di bawah. Jangan menambah wilayah, angka, atau fenomena yang tidak ada.',
    '2. Nada informatif, ramah, dan profesional. Teks biasa tanpa markdown (tanpa **, tanpa #judul). Emoji secukupnya.',
    '3. Panjang maksimal 1500 karakter. Akhiri dengan ajakan memantau info BMKG dan 3-5 hashtag.',
    '4. Keluarkan caption saja, tanpa pembuka atau penjelasan.',
    extraPrompt ? `Instruksi tambahan admin: ${extraPrompt}` : '',
    '',
    'DATA:',
    JSON.stringify(vars, null, 2),
    '',
    'Contoh gaya caption (jangan disalin mentah):',
    ...examples.slice(0, 3).map((e, i) => `--- Contoh ${i + 1} ---\n${e}`),
  ].filter((x) => x !== '').join('\n');

  const res = await axios.post(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    { contents: [{ parts: [{ text: prompt }] }] },
    { headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, timeout: timeoutMs }
  );
  const text = res.data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
  if (!text || text.length < 40) throw new Error('Respons AI kosong');
  return text.replace(/\*\*/g, '').slice(0, 2200);
}

/**
 * Caption sosmed: AI dulu, bila gagal → caption manual acak.
 * Hasil: { caption, source: 'ai' | 'manual', aiError?, vars }
 */
async function buildSosmedCaption(type, row, productSettings) {
  const settings = getCaptionSettings(type, productSettings);
  const vars = buildCaptionVars(type, row);
  const filledManual = settings.sosmedCaptions.map((t) => fillCaption(t, vars)).filter(Boolean);

  if (settings.aiCaptionEnabled) {
    try {
      const caption = await generateAiCaption({ type, vars, examples: filledManual, extraPrompt: settings.aiCaptionPrompt });
      return { caption, source: 'ai', vars };
    } catch (err) {
      const aiError = err.response?.data?.error?.message || err.message;
      console.warn(`[SOSMED] AI caption gagal (${type}): ${aiError} → pakai caption manual`);
      return { caption: pickRandom(filledManual) || vars.produk, source: 'manual', aiError, vars };
    }
  }
  return { caption: pickRandom(filledManual) || vars.produk, source: 'manual', vars };
}

/** Caption WhatsApp (satu template, tidak dikirim ke sosmed). */
function buildWaCaption(type, row, productSettings) {
  const settings = getCaptionSettings(type, productSettings);
  return fillCaption(settings.waCaption, buildCaptionVars(type, row));
}

module.exports = {
  PRODUCT_LABELS,
  CAPTION_KEYS,
  DEFAULT_CAPTIONS,
  DEFAULT_WA_CAPTION,
  buildCaptionVars,
  fillCaption,
  getCaptionSettings,
  buildSosmedCaption,
  buildWaCaption,
};
