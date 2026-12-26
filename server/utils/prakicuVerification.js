/**
 * Verifikasi prakicu harian terhadap curah hujan (CH). Pindahan dari Google Apps Script `prosesVerifikasiBulan`.
 * Fungsi murni: tanpa DB dan tanpa jam sistem.
 */
const { WILAYAH, PERIODE } = require('../config/prakicu');

const WILAYAH_IDS = WILAYAH.map((w) => w.id);
/** Kode CH yang bukan angka biasa. hujan null = tidak ada data, dilewati. */
const KODE_CH = { '-': false, TTU: true, 8888: true, 9999: null };
const MAX_MM = 1000;

/**
 * Isi sel CH → { kosong } | { mm } | { kode } | { error }.
 * Angka memakai titik atau koma desimal.
 */
function parseCh(raw) {
  if (raw === null || raw === undefined) return { kosong: true };
  const text = String(raw).trim();
  if (!text) return { kosong: true };
  if (/^[-–—]$/.test(text)) return { kode: '-' };
  if (/^ttu$/i.test(text)) return { kode: 'TTU' };
  if (!/^\d+([.,]\d+)?$/.test(text)) return { error: 'bukan angka' };
  const mm = Number(text.replace(',', '.'));
  if (mm === 8888 || mm === 9999) return { kode: String(mm) };
  if (mm > MAX_MM) return { error: `melebihi ${MAX_MM} mm` };
  return { mm: Math.round(mm * 100) / 100 };
}

/** CH tersimpan { mm, kode } → true (hujan) / false (tidak) / null (tidak ada data). Hujan bila > 0 mm. */
function isHujanCh(ch) {
  if (!ch) return null;
  if (ch.kode) return KODE_CH[ch.kode] ?? null;
  return ch.mm === null || ch.mm === undefined ? null : Number(ch.mm) > 0;
}

/** "Petir" saja tidak dihitung hujan; "Hujan Petir" dihitung. */
function isHujanCuaca(cuaca) {
  const text = String(cuaca || '').toLowerCase();
  return text.includes('hujan') && !text.includes('tidak hujan');
}

/** Prakiraan 4 periode → hujan bila salah satu periode hujan; null bila semua periode kosong. */
function isHujanPrakiraan(prakiraan) {
  const isi = PERIODE.map((p) => prakiraan?.[p.id]).filter(Boolean);
  return isi.length ? isi.some(isHujanCuaca) : null;
}

const nol = () => ({ a: 0, b: 0, c: 0, d: 0 });

/** bias/ts null = tidak terdefinisi (N/A). */
function hitungMetrik({ a, b, c, d }) {
  const n = a + b + c + d;
  return {
    n,
    pc: n ? (a + d) / n : null,
    bias: a + c ? (a + b) / (a + c) : null,
    ts: a + b + c ? a / (a + b + c) : null,
  };
}

/** PC tertinggi → Bias terdekat ke 1 → TS tertinggi → abjad; N/A paling bawah. */
function bandingkanPerforma(x, y) {
  const EPS = 1e-9;
  const pc = (y.pc ?? -1) - (x.pc ?? -1);
  if (Math.abs(pc) > EPS) return pc;
  const jarak = (m) => (m.bias === null ? Infinity : Math.abs(m.bias - 1));
  const [bx, by] = [jarak(x), jarak(y)];
  if (bx !== by && Math.abs(bx - by) > EPS) return bx - by;
  const ts = (y.ts ?? -1) - (x.ts ?? -1);
  if (Math.abs(ts) > EPS) return ts;
  return x.nama.localeCompare(y.nama);
}

/**
 * @param {Array<{ tgl, forecaster, data }>} prakicu satu baris per tanggal; data { <wilayahId>: { pagi, siang, malam, dini } }
 * @param {Array<{ tgl, wilayah, mm, kode }>} ch
 */
function buildVerifikasi(prakicu, ch) {
  const chByDate = new Map();
  for (const c of ch) {
    if (!chByDate.has(c.tgl)) chByDate.set(c.tgl, {});
    chByDate.get(c.tgl)[c.wilayah] = c;
  }

  const total = nol();
  const perForecaster = new Map();
  const perWilayah = new Map(WILAYAH.map((w) => [w.id, { nama: w.nama, ...nol() }]));
  const harian = [];

  for (const p of [...prakicu].sort((x, y) => x.tgl.localeCompare(y.tgl))) {
    const chHari = chByDate.get(p.tgl);
    if (!chHari) continue; // hari tanpa CH tidak dihitung
    const nama = String(p.forecaster || '').trim() || 'Tidak Tercatat';
    const key = nama.toLowerCase();
    if (!perForecaster.has(key)) perForecaster.set(key, { nama, hari: 0, ...nol() });
    const fc = perForecaster.get(key);
    fc.hari += 1;

    const hari = { tgl: p.tgl, forecaster: nama, ...nol(), hasil: {} };
    for (const id of WILAYAH_IDS) {
      const obs = isHujanCh(chHari[id]);
      const prak = isHujanPrakiraan(p.data?.[id]);
      if (obs === null || prak === null) continue;
      const sel = prak ? (obs ? 'a' : 'b') : (obs ? 'c' : 'd');
      hari.hasil[id] = sel;
      for (const target of [total, fc, perWilayah.get(id), hari]) target[sel] += 1;
    }
    harian.push({ ...hari, ...hitungMetrik(hari) });
  }

  const rank = (map) => [...map.values()].map((r) => ({ ...r, ...hitungMetrik(r) })).sort(bandingkanPerforma);
  return { total: { ...total, ...hitungMetrik(total) }, forecaster: rank(perForecaster), wilayah: rank(perWilayah), harian };
}

module.exports = { parseCh, isHujanCh, isHujanCuaca, isHujanPrakiraan, hitungMetrik, bandingkanPerforma, buildVerifikasi };
