/**
 * Data uji "teks panjang" untuk editor visual infografis, diturunkan dari sampleData form.
 * Tujuannya memeriksa apakah tata letak masih muat pada kasus terpadat. Tidak pernah dipakai di produksi.
 */
const { NTT_KABUPATEN } = require('../utils/infographicDataEnricher');

const LONG_POINT = 'Aktivitas Madden-Julian Oscillation (MJO) bersama gelombang Rossby ekuatorial dan belokan angin mendukung pertumbuhan awan hujan di sebagian besar wilayah Nusa Tenggara Timur';
const LONG_NAME = 'Maria Magdalena Kusumaningrum Wulandari, S.Tr.Met., M.Si';
const clone = (v) => JSON.parse(JSON.stringify(v || {}));
const kabupatenNames = () => NTT_KABUPATEN.map((k) => (typeof k === 'string' ? k : k.name || k.label || k.id));

const BUILDERS = {
  harian(d) {
    const all = kabupatenNames();
    for (const h of ['h1', 'h2', 'h3']) {
      d.raw_checkboxes[`${h}_waspada`] = all.slice(0, 8);
      d.raw_checkboxes[`${h}_siaga`] = all.slice(8, 16);
      d.raw_checkboxes[`${h}_awas`] = all.slice(16);
      d.raw_checkboxes[`${h}_angin`] = all;
    }
    d.dinamika_atmosfer = Array(8).fill(LONG_POINT).join('|||');
    d.himbauan = Array(4).fill(d.himbauan).join('|||');
  },
  mingguan(d) {
    const heavy = { genA: 'Cerah Berawan', genB: 'Berawan Tebal', rainOn: true, rainA: 'Hujan Sedang', rainB: 'Hujan Sangat Lebat', petir: true, angin: true };
    const weather = d.raw_json?.weatherData || {};
    for (const k of Object.keys(weather)) weather[k] = { p1: heavy, p2: heavy };
    d.peringatan = Array(4).fill(d.peringatan).join('|||');
  },
  bandara(d) {
    for (const p of Object.values(d.raw_json || {})) {
      Object.assign(p, { rainOn: true, rainA: 'Hujan Sedang', rainB: 'Hujan Sangat Lebat', petir: true, angin: true, awan: 'FEW CB 1300 FT - SCT 1500 FT - BKN 1700 FT - OVC 8000 FT' });
    }
    d.peringatan = Array(4).fill(d.peringatan).join('|||');
  },
  lewotobi(d) {
    d.input_json.kecamatan = ['Wulanggitang', 'Ile Bura', 'Titehena', 'Ilebura', 'Larantuka', 'Demon Pagong', 'Lewolema', 'Ile Mandiri', 'Tanjung Bunga', 'Solor Barat'];
    d.input_json.dampak = ['Banjir', 'Tanah Longsor', 'Jalan Licin', 'Pohon Tumbang', 'Banjir Lahar Hujan'];
    d.rekomendasi_json = [...(d.rekomendasi_json || []), ...(d.rekomendasi_json || [])];
  },
  'siaran-pers'(d) {
    const x = d.isi_json;
    const tingkat = ['sedang-lebat', 'sedang-sangat-lebat', 'lebat-sangat-lebat', 'sangat-lebat-ekstrem'];
    d.judul = 'INFORMASI CUACA DAN POTENSI CUACA EKSTREM MENJELANG LIBUR NATAL DAN TAHUN BARU';
    d.periode_mulai = '2026-12-28';
    d.periode_akhir = '2027-01-04';
    x.analisis = Array(4).fill(x.analisis[0]);
    x.faktor = [...x.faktor, ...x.faktor].slice(0, 6).map((f) => ({ nama: f.nama, ket: LONG_POINT.slice(0, 155) }));
    x.dampak = Array(3).fill(x.dampak).join('; ');
    x.wilayah = Object.fromEntries(kabupatenNames().map((k, i) => [k, tingkat[i % 4]]));
    x.pdPoin = Array(4).fill(x.pdPoin[1]);
    x.bagian = [1, 2, 3].map((n) => ({ judul: `Peringatan Dini Gelombang Tinggi Bagian ${n}`, posisi: 'sesudah', gaya: 'butir', isi: Array(4).fill(LONG_POINT) }));
    x.himbauan = [...x.himbauan, ...x.himbauan].map(({ ikon, html }) => ({ ikon, html, ringkas: '' }));
    x.glosarium = Array(8).fill({ istilah: 'Madden-Julian Oscillation (MJO)', arti: Array(2).fill(x.glosarium[3].arti).join(' ') });
  },
};

/** { ekstrem, kosong } untuk satu form. */
function buildTestData(form) {
  const ekstrem = clone(form.sampleData);
  for (const [key, value] of Object.entries(ekstrem)) {
    if (key === 'forecaster' || key === 'verifikator' || key === 'shift_leader') ekstrem[key] = LONG_NAME;
    else if (/narrative|remark/.test(key) && typeof value === 'string') ekstrem[key] = Array(3).fill(value).join(' ');
  }
  if (BUILDERS[form.id]) BUILDERS[form.id](ekstrem);
  const kosong = {};
  for (const key of ['tgl_id', 'mode']) if (form.sampleData?.[key] !== undefined) kosong[key] = form.sampleData[key];
  return { ekstrem, kosong };
}

module.exports = { buildTestData };
