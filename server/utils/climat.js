/**
 * climat.js — hitung sandi CLIMAT bulanan (FM 71) dari data sinoptik per jam BMKGSoft. Tanpa akses DB.
 *
 * Acuan: Peraturan BMKG No. 5/2022 (butir ditulis di komentar), dilengkapi Handbook CLIMAT WMO untuk data hilang.
 * Hari = 00.00–23.59 WITA, kecuali hujan (06.01 UTC hari H sampai 06.00 UTC H+1) dan matahari (dilaporkan 00 UTC H+1).
 * Karena itu diperlukan data satu hari sebelum dan satu hari sesudah bulan laporan.
 */
const STASIUN = { wmo: '97372', icao: 'WATT', heading: 'CSID53' };
const JAM_MS = 3600000;
const OFFSET_WITA = 8;

/** Kolom BMKGSoft yang dipakai: [kunci, nama kolom, nilai wajar min, maks]. Di luar batas = tidak ada data (mis. 9999). */
const KOLOM_JAM = [
  ['iw', 'wind_indicator_iw', 0, 4],
  ['ff', 'wind_speed_ff', 0, 199],
  ['vv', 'visibility_vv', 0, 100],
  ['ww', 'present_weather_ww', 0, 99],
  ['w1', 'past_weather_w1', 0, 9],
  ['w2', 'past_weather_w2', 0, 9],
  ['po', 'pressure_qfe_mb_derived', 850, 1080],
  ['p', 'pressure_qff_mb_derived', 850, 1080],
  ['t', 'temp_drybulb_c_tttttt', -10, 50],
  ['tx', 'temp_max_c_txtxtx', -10, 50],
  ['tn', 'temp_min_c_tntntn', -10, 50],
  ['rh', 'relative_humidity_pc', 1, 100],
  ['rr', 'rainfall_6h_rrr', 0, 8888],
  ['ir', 'rainfall_indicator_ir', 0, 4],
  ['ss', 'sunshine_h_sss', 0, 24],
];

/** Parameter harian yang tampil di tabel dan bisa dikoreksi. ts = hari guntur (true/false). */
const PARAM_HARIAN = [
  { id: 'po', label: 'Po', nama: 'Tekanan stasiun', satuan: 'hPa', min: 850, max: 1080 },
  { id: 'p', label: 'P', nama: 'Tekanan muka laut', satuan: 'hPa', min: 850, max: 1080 },
  { id: 't', label: 'T', nama: 'Suhu rata-rata', satuan: '°C', min: -10, max: 50 },
  { id: 'tx', label: 'Tx', nama: 'Suhu maksimum', satuan: '°C', min: -10, max: 50 },
  { id: 'tn', label: 'Tn', nama: 'Suhu minimum', satuan: '°C', min: -10, max: 50 },
  { id: 'e', label: 'e', nama: 'Tekanan uap air', satuan: 'hPa', min: 0, max: 60 },
  { id: 'r', label: 'R', nama: 'Curah hujan', satuan: 'mm', min: 0, max: 1000 },
  { id: 's', label: 'S', nama: 'Penyinaran matahari', satuan: 'jam', min: 0, max: 14 },
  { id: 'ff', label: 'Angin', nama: 'Kecepatan angin maksimum', satuan: 'kt', min: 0, max: 199 },
  { id: 'vv', label: 'Vis', nama: 'Jarak pandang minimum', satuan: 'km', min: 0, max: 100 },
];
/** Parameter bulanan seksi 1; dipakai juga sebagai nilai per tahun untuk data normal. */
const PARAM_BULANAN = [
  { id: 'po', label: 'Po', nama: 'Tekanan stasiun', satuan: 'hPa', min: 850, max: 1080, desimal: 1 },
  { id: 'p', label: 'P', nama: 'Tekanan muka laut', satuan: 'hPa', min: 850, max: 1080, desimal: 1 },
  { id: 't', label: 'T', nama: 'Suhu rata-rata', satuan: '°C', min: -10, max: 50, desimal: 1 },
  { id: 'sd', label: 'St', nama: 'Simpangan baku suhu', satuan: '°C', min: 0, max: 20, desimal: 1 },
  { id: 'tx', label: 'Tx', nama: 'Suhu maksimum', satuan: '°C', min: -10, max: 50, desimal: 1 },
  { id: 'tn', label: 'Tn', nama: 'Suhu minimum', satuan: '°C', min: -10, max: 50, desimal: 1 },
  { id: 'e', label: 'e', nama: 'Tekanan uap air', satuan: 'hPa', min: 0, max: 60, desimal: 1 },
  { id: 'r', label: 'R', nama: 'Curah hujan', satuan: 'mm', min: 0, max: 9000, desimal: 1 },
  { id: 'nr', label: 'nr', nama: 'Hari hujan ≥ 1 mm', satuan: 'hari', min: 0, max: 31, desimal: 0 },
  { id: 's', label: 'S', nama: 'Penyinaran matahari', satuan: 'jam', min: 0, max: 450, desimal: 1 },
];

const p2 = (n) => String(n).padStart(2, '0');
const ada = (v) => v !== null && v !== undefined;
const jumlah = (list) => list.reduce((a, b) => a + b, 0);
const rata = (list) => jumlah(list) / list.length;
/** Pembulatan biasa (setengah ke atas) tanpa galat pecahan biner; simetris untuk nilai negatif. */
function bulat(x, desimal = 0) {
  const f = 10 ** desimal;
  return (Math.sign(x) * Math.floor(Math.abs(x) * f + 0.5 + 1e-7)) / f;
}

const jumlahHari = (bulan) => new Date(Date.UTC(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)), 0)).getUTCDate();
const awalBulan = (bulan) => Date.UTC(Number(bulan.slice(0, 4)), Number(bulan.slice(5, 7)) - 1, 1);
/** Kunci jam "YYYY-MM-DD HH" (UTC), sama dengan kolom timestamp BMKGSoft. */
const kunci = (ms) => new Date(ms).toISOString().slice(0, 13).replace('T', ' ');

/** Jam yang dipakai: 16 UTC H-1 (00.00 WITA) sampai 06 UTC hari pertama bulan berikutnya. */
function rentangJam(bulan) {
  const mulai = awalBulan(bulan) - OFFSET_WITA * JAM_MS;
  const akhir = awalBulan(bulan) + (jumlahHari(bulan) * 24 + 6) * JAM_MS;
  return { mulai, akhir };
}

function angka(raw) {
  const text = String(raw ?? '').trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

function bacaWaktu(raw) {
  if (typeof raw === 'number') return kunci(Math.round((Date.UTC(1899, 11, 30) + raw * 24 * JAM_MS) / JAM_MS) * JAM_MS);
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2})(?::00(?::00)?)?$/.exec(String(raw ?? '').trim());
  if (!m) return null;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4]);
  const k = `${m[1]}-${m[2]}-${m[3]} ${p2(m[4])}`;
  return kunci(ms) === k ? k : null;
}

/**
 * Baca ekspor "Form Sinop" BMKGSoft (baris sel dari CSV/xlsx). Kolom dicari dari namanya. Nama pengamat tidak dibaca.
 * @returns {{ jam: Object, dibaca: number, diluar: number, ganda: number }} jam: { "YYYY-MM-DD HH": { po, p, … } }, hanya jam yang dipakai bulan ini
 */
function bacaSinop(rows, bulan) {
  const iHead = rows.slice(0, 10).findIndex((r) => r.some((c) => String(c).trim().toLowerCase() === 'timestamp'));
  if (iHead < 0) throw new Error('Kolom "timestamp" tidak ditemukan. Unggah ekspor Form Sinop dari BMKGSoft.');
  const kolom = new Map(rows[iHead].map((c, i) => [String(c).trim().toLowerCase(), i]));
  const kurang = KOLOM_JAM.filter(([, nama]) => !kolom.has(nama)).map(([, nama]) => nama);
  if (kurang.length) throw new Error(`Kolom ini tidak ada di berkas: ${kurang.join(', ')}. Unduh data sinop tanpa menghilangkan parameter.`);
  const { mulai, akhir } = rentangJam(bulan);
  const [min, max] = [kunci(mulai), kunci(akhir)];
  const iWaktu = kolom.get('timestamp');
  const iStasiun = kolom.get('station_id');
  const jam = {};
  let dibaca = 0;
  let diluar = 0;
  let ganda = 0;
  for (const row of rows.slice(iHead + 1)) {
    const k = bacaWaktu(row[iWaktu]);
    if (!k) continue;
    if (iStasiun !== undefined) {
      const id = angka(row[iStasiun]);
      if (id !== null && String(id) !== STASIUN.wmo) throw new Error(`Berkas ini berisi data stasiun ${id}, bukan ${STASIUN.wmo}.`);
    }
    dibaca += 1;
    if (k < min || k > max) { diluar += 1; continue; }
    const isi = {};
    for (const [id, nama, lo, hi] of KOLOM_JAM) {
      const v = angka(row[kolom.get(nama)]);
      if (v !== null && v >= lo && v <= hi) isi[id] = v;
    }
    if (jam[k]) ganda += 1;
    jam[k] = isi;
  }
  return { jam, dibaca, diluar, ganda };
}

// ── Nilai harian ────────────────────────────────────────────
/** Jam UTC untuk rata-rata harian, relatif 00 UTC hari H: 18, 21 (H-1), 00 … 15 (butir I.7, III.1.3). */
const JAM_RATA = [-6, -3, 0, 3, 6, 9, 12, 15];

/** Rata-rata harian: 8 jam; bila ada yang kosong, 4 jam utama atau 4 jam sela; selain itu hilang (butir I.8). */
function rataHarian(nilai) {
  const pakai = [nilai, nilai.filter((_, i) => i % 2 === 0), nilai.filter((_, i) => i % 2 === 1)].find((l) => l.every(ada));
  return pakai ? { v: bulat(rata(pakai), 1), kurang: pakai.length < 8 } : { v: null, kurang: false };
}

/** Tekanan uap air per jam dari RH dan suhu (butir III.1.5). */
const uapAir = (rh, t) => bulat((rh / 100) * bulat(6.112 * Math.exp((17.62 * t) / (243.12 + t)), 3), 1);

/** Hujan 6 jam: 8888 = tidak terukur (0 mm), kosong dengan iR 3 = tidak ada hujan, selain itu hilang. */
function hujan6(isi) {
  if (!isi) return null;
  if (isi.rr === 8888) return { mm: 0, ttu: true };
  if (ada(isi.rr)) return { mm: isi.rr };
  return isi.ir === 3 ? { mm: 0 } : null;
}

const WW_GUNTUR = new Set([17, 91, 92, 93, 94, 95, 96, 97, 98, 99]);

function hitungHarian(jam, bulan) {
  const hari = [];
  for (let d = 0; d < jumlahHari(bulan); d += 1) {
    const nol = awalBulan(bulan) + d * 24 * JAM_MS;
    const pada = (j) => jam[kunci(nol + j * JAM_MS)];
    const delapan = JAM_RATA.map(pada);
    const n = { po: rataHarian(delapan.map((x) => x?.po)), p: rataHarian(delapan.map((x) => x?.p)), t: rataHarian(delapan.map((x) => x?.t)),
      e: rataHarian(delapan.map((x) => (ada(x?.rh) && ada(x?.t) ? uapAir(x.rh, x.t) : null))) };
    const rr = [12, 18, 24, 30].map((j) => hujan6(pada(j)));
    // Angin, jarak pandang, dan cuaca: 24 jam lokal (00.00–23.00 WITA)
    const lokal = Array.from({ length: 24 }, (_, i) => pada(i - OFFSET_WITA)).filter(Boolean);
    const ff = lokal.map((x) => x.ff).filter(ada);
    const vv = lokal.map((x) => x.vv).filter(ada);
    const ww = lokal.map((x) => x.ww).filter(ada);
    const guntur = ww.some((w) => WW_GUNTUR.has(w));
    const ragu = !guntur && [ww.includes(29) && 'ww 29', lokal.some((x) => x.w1 === 9) && 'W1 = 9', lokal.some((x) => x.w2 === 9) && 'W2 = 9'].filter(Boolean);
    hari.push({
      tgl: `${bulan}-${p2(d + 1)}`,
      nilai: {
        po: n.po.v, p: n.p.v, t: n.t.v, e: n.e.v,
        tx: pada(12)?.tx ?? null,
        tn: pada(0)?.tn ?? null,
        r: rr.every(Boolean) ? bulat(jumlah(rr.map((x) => x.mm)), 1) : null,
        s: pada(24)?.ss ?? null,
        ff: ff.length ? Math.max(...ff) : null,
        vv: vv.length ? Math.min(...vv) : null,
        ts: ww.length ? guntur : null,
      },
      ttu: rr.some((x) => x?.ttu),
      empatJam: ['po', 'p', 't', 'e'].filter((k) => n[k].kurang),
      tsRagu: ragu || [],
      jamLokal: lokal.length,
    });
  }
  return hari;
}

/** Terapkan koreksi petugas: { tgl: { param: angka|true|false|null } }; null = dinyatakan tidak ada data. */
const pakaiKoreksi = (hari, koreksi) => hari.map((h) => ({ ...h, dipakai: { ...h.nilai, ...(koreksi?.[h.tgl] || {}) } }));

// ── Nilai bulanan ───────────────────────────────────────────
/** Lebih dari 10 hari, atau 5 hari berturut-turut, tidak ada data → parameter tidak dihitung (Handbook WMO 1.2.2). */
function terlaluBanyakHilang(list) {
  let urut = 0;
  let maks = 0;
  for (const v of list) { urut = ada(v) ? 0 : urut + 1; maks = Math.max(maks, urut); }
  return list.filter((v) => !ada(v)).length > 10 || maks >= 5;
}

function hitungBulanan(hari) {
  const kol = (id) => hari.map((h) => h.dipakai[id]);
  const hilang = {};
  const hasil = {};
  const olah = (id, fn) => {
    const list = kol(id);
    hilang[id] = list.filter((v) => !ada(v)).length;
    hasil[id] = terlaluBanyakHilang(list) ? null : fn(list.filter(ada));
  };
  ['po', 'p', 't', 'tx', 'tn', 'e'].forEach((id) => olah(id, rata));
  ['r', 's'].forEach((id) => olah(id, jumlah));
  hasil.nr = hasil.r === null ? null : kol('r').filter((v) => ada(v) && v >= 1).length;
  // Simpangan baku dari rata-rata harian, pembagi n-1 (butir III.1.10)
  const t = kol('t').filter(ada);
  hasil.sd = hasil.t === null || t.length < 2 ? null : Math.sqrt(jumlah(t.map((v) => (v - rata(t)) ** 2)) / (t.length - 1));
  return { hasil, hilang };
}

// ── Data normal (nilai bulan yang sama dari tahun-tahun lain) ──
const MIN_TAHUN_NORMAL = 10;
const TAHUN_RD = 30;

/** @param {Array<{tahun:number}>} nilaiTahunan baris untuk bulan kalender yang sama */
function hitungNormal(nilaiTahunan, awal, akhir) {
  if (!awal || !akhir) return null;
  const n = akhir - awal + 1;
  const baris = nilaiTahunan.filter((x) => x.tahun >= awal && x.tahun <= akhir);
  const nilai = {};
  const hilang = {};
  for (const { id } of PARAM_BULANAN) {
    const list = baris.map((x) => x[id]).filter(ada);
    hilang[id] = n - list.length;
    nilai[id] = list.length >= MIN_TAHUN_NORMAL ? rata(list) : null;
  }
  return { awal, akhir, nilai, hilang, cukup: Object.values(nilai).some(ada) };
}

/** Golongan hujan 0–6 terhadap 30 tahun data (butir III.1, tabel 13–14); null bila belum 30 tahun. */
function hitungRd(r, hujanTahunan) {
  if (!ada(r) || hujanTahunan.length !== TAHUN_RD) return null;
  const urut = [...hujanTahunan].sort((a, b) => a - b);
  if (r < urut[0]) return 0;
  if (r > urut[TAHUN_RD - 1]) return 6;
  const batas = [6, 12, 18, 24].map((i) => (urut[i - 1] + urut[i]) / 2);
  return 1 + batas.filter((b) => r > b).length;
}

// ── Penyandian ──────────────────────────────────────────────
const digit = (v, n) => (ada(v) ? String(v).padStart(n, '0') : '/'.repeat(n));
const tekanan = (v) => (ada(v) ? digit(Math.round(bulat(v, 1) * 10) % 10000, 4) : '////');
const persepuluh = (v, n = 3) => (ada(v) ? digit(Math.round(Math.abs(bulat(v, 1)) * 10), n) : '/'.repeat(n));
const tanda = (v) => (ada(v) ? (bulat(v, 1) < 0 ? '1' : '0') : '/');
/** Butir II.1.6: 0 < R < 1 mm → 9999; ≥ 8899 mm → 8899. */
const sandiHujan = (r) => {
  if (!ada(r)) return '////';
  if (r > 0 && r < 1) return '9999';
  return digit(Math.min(bulat(r), 8899), 4);
};

function sandiPersenMatahari(s, normal) {
  if (!ada(s) || !ada(normal)) return '///';
  if (normal <= 0) return '999';
  const persen = bulat((s / normal) * 100);
  return s > 0 && persen < 1 ? '001' : digit(Math.min(persen, 998), 3);
}

/** Kelompok yang semua parameternya kosong tidak ditulis (butir I.3). */
const kelompok = (nilai, teks) => (nilai.some(ada) ? [teks] : []);

function sandiSeksi1({ nilai: v, hilang, rd, normal }) {
  return ['111',
    ...kelompok([v.po], `1${tekanan(v.po)}`),
    ...kelompok([v.p], `2${tekanan(v.p)}`),
    ...kelompok([v.t], `3${tanda(v.t)}${persepuluh(v.t)}${persepuluh(v.sd)}`),
    ...kelompok([v.tx, v.tn], `4${tanda(v.tx)}${persepuluh(v.tx)}${tanda(v.tn)}${persepuluh(v.tn)}`),
    ...kelompok([v.e], `5${persepuluh(v.e)}`),
    ...kelompok([v.r, v.nr], `6${sandiHujan(v.r)}${rd ?? '/'}${digit(v.nr, 2)}`),
    ...kelompok([v.s], `7${digit(ada(v.s) ? bulat(v.s) : null, 3)}${sandiPersenMatahari(v.s, normal?.nilai.s)}`),
    `8${p2(Math.max(hilang.po, hilang.p))}${p2(hilang.t)}${Math.min(hilang.tx, 9)}${Math.min(hilang.tn, 9)}`,
    `9${p2(hilang.e)}${p2(hilang.r)}${p2(hilang.s)}`,
  ].join(' ');
}

function sandiSeksi2(normal) {
  if (!normal?.cukup) return null;
  const { nilai: v, hilang: h } = normal;
  return ['222', `0${p2(normal.awal % 100)}${p2(normal.akhir % 100)}`,
    ...kelompok([v.po], `1${tekanan(v.po)}`),
    ...kelompok([v.p], `2${tekanan(v.p)}`),
    ...kelompok([v.t], `3${tanda(v.t)}${persepuluh(v.t)}${persepuluh(v.sd)}`),
    ...kelompok([v.tx, v.tn], `4${tanda(v.tx)}${persepuluh(v.tx)}${tanda(v.tn)}${persepuluh(v.tn)}`),
    ...kelompok([v.e], `5${persepuluh(v.e)}`),
    ...kelompok([v.r, v.nr], `6${sandiHujan(v.r)}${digit(ada(v.nr) ? bulat(v.nr) : null, 2)}`),
    ...kelompok([v.s], `7${digit(ada(v.s) ? bulat(v.s) : null, 3)}`),
    `8${p2(Math.max(h.po, h.p))}${p2(h.t)}${p2(Math.max(h.tx, h.tn))}`,
    `9${p2(h.e)}${p2(h.r)}${p2(h.s)}`,
  ].join(' ');
}

/** Ambang angin 10/20/30 m/s, atau 20/40/60 knot bila iw 3/4 (Tabel 20). */
const ambangAngin = (iw) => (iw >= 3 ? [20, 40, 60] : [10, 20, 30]);

function sandiSeksi3(hari, iw, tulisSemua) {
  const hitung = (id, uji) => p2(hari.filter((h) => ada(h.dipakai[id]) && uji(h.dipakai[id])).length);
  const lebih = (id, ...batas) => batas.map((b) => hitung(id, (v) => v >= b)).join('');
  const kurang = (id, ...batas) => batas.map((b) => hitung(id, (v) => v < b)).join('');
  const grup = [
    `0${lebih('tx', 25, 30)}`,
    `1${lebih('tx', 35, 40)}`,
    `2${kurang('tn', 0)}${kurang('tx', 0)}`,
    `3${lebih('r', 1, 5)}`,
    `4${lebih('r', 10, 50)}`,
    `5${lebih('r', 100, 150)}`,
    `8${lebih('ff', ...ambangAngin(iw))}`,
    `9${kurang('vv', 0.05, 0.1, 1)}`,
  ].filter((g) => tulisSemua || /[1-9]/.test(g.slice(1))); // kelompok serba nol tidak dilaporkan (butir III.3)
  return grup.length ? ['333', ...grup].join(' ') : null;
}

function ekstrem(hari, id, pilih) {
  const list = hari.map((h) => h.dipakai[id]);
  if (!list.every(ada)) return null; // satu hari hilang → kelompok tidak dilaporkan (butir I.4)
  const v = pilih(...list);
  const tgl = list.flatMap((x, i) => (x === v ? [i + 1] : []));
  return { v, tgl, sandiTgl: p2(tgl[0] + (tgl.length > 1 ? 50 : 0)) };
}

function sandiSeksi4(hari, iw, tulisSemua) {
  const e = {
    tMaks: ekstrem(hari, 't', Math.max), tMin: ekstrem(hari, 't', Math.min),
    tx: ekstrem(hari, 'tx', Math.max), tn: ekstrem(hari, 'tn', Math.min),
    r: ekstrem(hari, 'r', Math.max), ff: ekstrem(hari, 'ff', Math.max),
  };
  const suhu = (no, x) => (x ? [`${no}${tanda(x.v)}${persepuluh(x.v)}${x.sandiTgl}`] : []);
  const ts = hari.map((h) => h.dipakai.ts);
  const hariTs = ts.filter(Boolean).length;
  const teks = ['444',
    ...suhu(0, e.tMaks), ...suhu(1, e.tMin), ...suhu(2, e.tx), ...suhu(3, e.tn),
    ...(e.r ? [`4${persepuluh(e.r.v, 4)}${e.r.sandiTgl}`] : []),
    ...(e.ff ? [`5${iw}${persepuluh(e.ff.v)}${e.ff.sandiTgl}`] : []),
    ...(ts.every(ada) ? [`6${p2(hariTs)}00`] : []), // hujan es tidak diamati di NTT → 00
    ...(tulisSemua ? ['711200'] : []), // jam baca suhu ekstrem standar 12/00 UTC tidak perlu ditulis
  ];
  return { sandi: teks.length > 1 ? teks.join(' ') : null, ekstrem: { ...e, ts: { v: hariTs, tgl: ts.flatMap((x, i) => (x ? [i + 1] : [])) } } };
}

// ── Pemeriksaan ─────────────────────────────────────────────
function periksaJam(jam, bulan) {
  const { mulai, akhir } = rentangJam(bulan);
  const batasBulan = awalBulan(bulan) + jumlahHari(bulan) * 24 * JAM_MS;
  const bagian = { sebelum: { ada: 0, perlu: 0 }, bulan: { ada: 0, perlu: 0 }, sesudah: { ada: 0, perlu: 0 } };
  const hilang = [];
  for (let ms = mulai; ms <= akhir; ms += JAM_MS) {
    const b = ms < awalBulan(bulan) ? 'sebelum' : ms < batasBulan ? 'bulan' : 'sesudah';
    bagian[b].perlu += 1;
    if (jam[kunci(ms)]) bagian[b].ada += 1; else hilang.push(kunci(ms));
  }
  return { ...bagian, hilang };
}

function periksa({ hari, bulanan, normal, periode }) {
  const temuan = [];
  const tambah = (tingkat, teks, tgl = []) => temuan.push({ tingkat, teks, tgl });
  const nama = Object.fromEntries(PARAM_HARIAN.map((x) => [x.id, x.nama]));
  for (const { id } of PARAM_HARIAN) {
    const tgl = hari.filter((h) => !ada(h.dipakai[id])).map((h) => h.tgl);
    if (tgl.length) tambah('hilang', `${nama[id]}: ${tgl.length} hari tanpa data${id in bulanan.hasil && bulanan.hasil[id] === null ? ', terlalu banyak sehingga tidak dihitung' : ''}.`, tgl);
  }
  const tsHilang = hari.filter((h) => !ada(h.dipakai.ts)).map((h) => h.tgl);
  if (tsHilang.length) tambah('hilang', `Hari guntur: ${tsHilang.length} hari tanpa data cuaca, jadi kelompok 6 seksi 4 tidak ditulis.`, tsHilang);
  for (const h of hari) {
    const v = h.dipakai;
    if (h.tsRagu.length && !('ts' in (h.koreksi || {}))) tambah('guntur', `Guntur hanya tercatat sebagai ${h.tsRagu.join(' dan ')}. Tentukan apakah dihitung hari guntur.`, [h.tgl]);
    if (ada(v.tx) && ada(v.tn) && v.tn > v.tx) tambah('nilai', `Suhu minimum ${v.tn} lebih tinggi dari maksimum ${v.tx}.`, [h.tgl]);
    if (ada(v.t) && ((ada(v.tx) && v.t > v.tx) || (ada(v.tn) && v.t < v.tn))) tambah('nilai', `Suhu rata-rata ${v.t} di luar suhu minimum dan maksimum.`, [h.tgl]);
    if (ada(v.po) && ada(v.p) && v.po >= v.p) tambah('nilai', `Tekanan stasiun ${v.po} tidak lebih rendah dari tekanan muka laut ${v.p}.`, [h.tgl]);
    if (ada(v.s) && v.s > 13) tambah('nilai', `Penyinaran matahari ${v.s} jam melebihi panjang hari.`, [h.tgl]);
  }
  const empat = hari.filter((h) => h.empatJam.length).map((h) => h.tgl);
  if (empat.length) tambah('info', 'Rata-rata harian memakai 4 pengamatan karena ada jam yang kosong.', empat);
  const jarang = hari.filter((h) => h.jamLokal < 24 && h.jamLokal > 0).map((h) => h.tgl);
  if (jarang.length) tambah('info', 'Angin, jarak pandang, dan guntur dibaca dari kurang dari 24 jam pengamatan.', jarang);
  if (!periode) tambah('info', 'Periode data normal belum dipilih, jadi seksi 2 tidak ditulis.');
  else if (!normal?.cukup) tambah('info', `Data normal ${periode.awal}–${periode.akhir} belum mencapai ${MIN_TAHUN_NORMAL} tahun, jadi seksi 2 tidak ditulis.`);
  return temuan;
}

/**
 * Hitung satu laporan.
 * @param {object} x
 * @param {string} x.bulan 'YYYY-MM'
 * @param {object} x.jam data per jam hasil bacaSinop
 * @param {object} [x.koreksi] { tgl: { param: nilai } }
 * @param {object} [x.koreksiBulanan] { param: angka }
 * @param {{ tulisSemua?: boolean, normalAwal?: number, normalAkhir?: number }} [x.opsi]
 * @param {Array} [x.nilaiTahunan] nilai bulan kalender yang sama, { tahun, po, p, … }
 */
function hitungClimat({ bulan, jam, koreksi = {}, koreksiBulanan = {}, opsi = {}, nilaiTahunan = [] }) {
  const hari = pakaiKoreksi(hitungHarian(jam, bulan), koreksi).map((h) => ({ ...h, koreksi: koreksi[h.tgl] || {} }));
  const bulanan = hitungBulanan(hari);
  const dipakai = { ...bulanan.hasil, ...koreksiBulanan };
  const periode = opsi.normalAwal && opsi.normalAkhir ? { awal: opsi.normalAwal, akhir: opsi.normalAkhir } : null;
  const normal = periode && hitungNormal(nilaiTahunan, periode.awal, periode.akhir);
  const hujanRd = periode ? nilaiTahunan.filter((x) => x.tahun > periode.akhir - TAHUN_RD && x.tahun <= periode.akhir && ada(x.r)).map((x) => x.r) : [];
  const rd = hitungRd(dipakai.r, hujanRd);
  const iw = Object.values(jam).map((x) => x.iw).filter((x) => [0, 1, 3, 4].includes(x)).at(-1) ?? 4;

  const adaData = hari.some((h) => Object.values(h.dipakai).some(ada));
  const seksi4 = sandiSeksi4(hari, iw, opsi.tulisSemua);
  const baris = adaData ? [
    `CLIMAT ${bulan.slice(5, 7)}${bulan.slice(1, 4)} ${STASIUN.wmo}`,
    sandiSeksi1({ nilai: dipakai, hilang: bulanan.hilang, rd, normal }),
    sandiSeksi2(normal),
    sandiSeksi3(hari, iw, opsi.tulisSemua),
    seksi4.sandi,
  ].filter(Boolean) : [];
  return {
    hari,
    bulanan: { hitungan: bulanan.hasil, dipakai, hilang: bulanan.hilang },
    normal,
    rd: { nilai: rd, tahun: hujanRd.length, perlu: TAHUN_RD },
    ekstrem: seksi4.ekstrem,
    kelengkapan: periksaJam(jam, bulan),
    temuan: adaData ? periksa({ hari, bulanan, normal, periode }) : [],
    sandi: baris.length ? `${baris.join('\n')}=` : null,
  };
}

module.exports = { STASIUN, PARAM_HARIAN, PARAM_BULANAN, bacaSinop, hitungClimat, hitungNormal, hitungRd, jumlahHari, bulat };
