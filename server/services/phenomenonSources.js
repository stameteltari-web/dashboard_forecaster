/**
 * Sumber gambar fenomena infografis yang bisa diambil petugas dari dashboard (tombol Ambil gambar).
 * Alamatnya tetap di berkas ini; client hanya mengirim id sumber, tidak pernah URL.
 * Hasilnya dipotong di browser lalu disimpan lewat unggahan biasa (POST /dashboard/infographic-image).
 */
const { downloadImage } = require('../utils/assetProxyHelper');

const TCWC = 'https://tropicalcyclone.bmkg.go.id/cms';
const NCICS = 'https://ncics.org/pub/mjo/v2/map';
const SIMPAN_MS = 10 * 60 * 1000;
const MAKS_SIMPAN = 30;
const TIPE_GAMBAR = /^image\/(png|jpeg|gif|webp)\b/i;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const SATELIT = {
  id: 'himawari', label: 'Satelit Himawari-9 (Indonesia)', sumber: 'BMKG',
  url: 'https://inderaja.bmkg.go.id/IMAGE/HIMA/H08_EH_Indonesia.png',
};
const ncics = (kode, nama) => [
  { id: `ncics-${kode}-indonesia`, label: `${nama}, wilayah Indonesia`, sumber: 'NCICS', url: `${NCICS}/olr.cfs.${kode}.indonesia.1.png` },
  { id: `ncics-${kode}-timur`, label: `${nama}, Samudra Hindia sampai Pasifik`, sumber: 'NCICS', url: `${NCICS}/olr.cfs.${kode}.east.1.png` },
];

const SUMBER = {
  siklon: [SATELIT],
  mjo: [
    ...ncics('mjo', 'Peta MJO'),
    { id: 'bom-rmm', label: 'Diagram fase MJO 40 hari terakhir', sumber: 'BoM Australia', url: 'https://www.bom.gov.au/clim_data/IDCKGEM000/rmm.phase.Last40days.gif' },
  ],
  kelvin: ncics('kelvin', 'Peta gelombang Kelvin'),
  rossby: ncics('er', 'Peta gelombang Rossby'),
  lainnya: [SATELIT, ...ncics('all', 'Peta semua gelombang')],
};

/** Jenis sumber untuk satu aturan. Fenomena buatan admin dikenali dari nama dan kata kuncinya. */
function jenisSumber(rule) {
  const teks = [rule.id, rule.label, ...(rule.keywords || [])].join(' ').toLowerCase();
  if (/siklon\b|cyclone|badai tropis/.test(teks)) return 'siklon';
  if (/\bmjo\b|madden/.test(teks)) return 'mjo';
  if (/kelvin/.test(teks)) return 'kelvin';
  if (/rossby/.test(teks)) return 'rossby';
  return 'lainnya';
}

// Hasil disimpan sebentar di memori: daftar, cuplikan, dan gambar yang dipilih memakai satu unduhan.
const simpanan = new Map();
function sekali(kunci, ambil) {
  const lama = simpanan.get(kunci);
  if (lama && Date.now() - lama.at < SIMPAN_MS) return lama.janji;
  const janji = ambil();
  simpanan.delete(kunci);
  simpanan.set(kunci, { at: Date.now(), janji });
  janji.catch(() => { if (simpanan.get(kunci)?.janji === janji) simpanan.delete(kunci); });
  while (simpanan.size > MAKS_SIMPAN) simpanan.delete(simpanan.keys().next().value);
  return janji;
}

const unduh = (url) => sekali(url, async () => {
  const hasil = await downloadImage(url);
  if (!TIPE_GAMBAR.test(hasil.contentType)) throw Object.assign(new Error('Sumber tidak mengirim gambar PNG/JPG/GIF/WEBP'), { statusCode: 502 });
  return hasil;
});

const FIELDS_TCWC = [
  'tc_id.name', 'tc_id.is_cyclone',
  ...['id', 'type', 'title', 'filesize', 'uploaded_on'].map((f) => `infografis.directus_files_id.${f}`),
].join(',');

function namaSistem(tc) {
  const nama = String(tc?.name || '').replace(/^BIBIT SIKLON TROPIS\s+|^SIKLON TROPIS\s+/i, '').trim().slice(0, 40);
  if (!tc?.is_cyclone) return `Bibit Siklon ${nama.toUpperCase()}`;
  return `Siklon ${nama.toLowerCase().replace(/(^|\s)\S/g, (h) => h.toUpperCase())}`;
}

/** Infografis siklon/bibit siklon yang sedang aktif menurut TCWC Jakarta (peta jejaknya hanya PDF, jadi tidak dipakai). */
const daftarTcwc = () => sekali('tcwc', async () => {
  const filter = JSON.stringify({ tc_id: { is_current: { _eq: true } }, final_publication: { _eq: true } });
  const res = await fetch(`${TCWC}/items/tc_production?limit=10&sort=-date_created&fields=${FIELDS_TCWC}&filter=${encodeURIComponent(filter)}`, {
    redirect: 'manual', signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'PortalForecaster/1.0', Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const { data } = await res.json();
  const peta = new Map(); // satu infografis sering dilampirkan pada beberapa sistem sekaligus
  (Array.isArray(data) ? data : []).forEach((row) => {
    (row.infografis || []).forEach(({ directus_files_id: f }) => {
      if (!f || !UUID.test(f.id) || !TIPE_GAMBAR.test(f.type || '')) return;
      const jenis = /dampak/i.test(f.title || '') ? 'dampak' : 'infografis';
      const kunci = `${f.title}|${f.filesize}`;
      const nama = namaSistem(row.tc_id);
      const ada = peta.get(kunci);
      if (ada) { if (!ada.sistem.includes(nama)) ada.sistem.push(nama); return; }
      peta.set(kunci, { id: `tcwc-${f.id}`, jenis, sistem: [nama], waktu: f.uploaded_on || null, url: `${TCWC}/assets/${f.id}` });
    });
  });
  const AWALAN = { dampak: 'Peta dampak', infografis: 'Infografis' };
  return [...peta.values()]
    .sort((a, b) => a.jenis.localeCompare(b.jenis))
    .map(({ sistem, jenis, ...s }) => ({ ...s, kunci: `tcwc-${jenis}`, label: `${AWALAN[jenis]} ${sistem.reverse().join(' dan ')}`, sumber: 'TCWC Jakarta, BMKG' }));
});

async function semuaSumber(rule) {
  const jenis = jenisSumber(rule);
  const tetap = SUMBER[jenis];
  if (jenis !== 'siklon') return { sumber: tetap, catatan: '' };
  try {
    const tcwc = await daftarTcwc();
    return { sumber: [...tcwc, ...tetap], catatan: tcwc.length ? '' : 'TCWC Jakarta tidak memuat infografis siklon atau bibit siklon yang aktif saat ini.' };
  } catch (err) {
    console.warn('[Sumber fenomena] TCWC gagal:', err.message);
    return { sumber: tetap, catatan: 'Infografis TCWC Jakarta gagal diambil. Coba lagi sebentar.' };
  }
}

/** Pilihan gambar untuk satu fenomena. Sumber yang sedang gagal tidak ditampilkan, tetapi disebut di catatan. */
async function daftarSumber(rule) {
  const { sumber, catatan } = await semuaSumber(rule);
  const hasil = await Promise.all(sumber.map((s) => unduh(s.url).then((g) => ({ s, g }), () => ({ s, g: null }))));
  const gagal = hasil.filter((h) => !h.g).map((h) => h.s.label);
  return {
    items: hasil.filter((h) => h.g).map(({ s, g }) => ({ id: s.id, kunci: s.kunci || s.id, label: s.label, sumber: s.sumber, waktu: s.waktu || g.lastModified || null })),
    catatan: [catatan, gagal.length ? `Gagal diambil: ${gagal.join('; ')}.` : ''].filter(Boolean).join(' '),
  };
}

async function ambilGambarSumber(rule, id) {
  const { sumber } = await semuaSumber(rule);
  const s = sumber.find((x) => x.id === id);
  if (!s) throw Object.assign(new Error('Sumber gambar tidak tersedia lagi. Muat ulang daftarnya.'), { statusCode: 404 });
  return unduh(s.url);
}

module.exports = { daftarSumber, ambilGambarSumber };
