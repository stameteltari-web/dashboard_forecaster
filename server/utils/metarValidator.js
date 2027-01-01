/**
 * METAR Validator — validasi sandi METAR/SPECI sebelum dikirim ke GTS/BMKGsatu.
 * Acuan utama: Peraturan Deputi Bidang Meteorologi BMKG No. 1 Tahun 2017 (Lampiran, butir A–K dan 4).
 * Pelengkap: SOP AWOS No. 001/2022 (Lampiran II) dan WMO-No. 782 edisi 2025.
 *
 * Fungsi murni (tanpa DB). METAR sebelumnya diambil di routes/metarValidator.js lalu diberikan ke applyMetarContext().
 * Tingkat temuan: 'error' (melanggar format/ketentuan), 'warning' (perlu dinilai observer), 'info'.
 */
const { AERODROME_BY_ICAO, tokenize, resolveDdhh, wxToId, elementsToId } = require('./tafValidator');

const RULES = {
  A1: { label: 'Kelompok identifikasi (METAR/SPECI, COR, ICAO, waktu)', ref: 'A.1–A.4' },
  A2: { label: 'Indikator lokasi bandara di NTT', ref: 'A.3; butir 5' },
  A3: { label: 'Waktu pengamatan', ref: 'A.4; butir 5' },
  A4: { label: 'Penulisan AUTO / NIL', ref: 'A.2, A.5' },
  A5: { label: 'Diakhiri tanda "="', ref: 'SOP AWOS 001/2022 Lampiran II' },
  A6: { label: 'Semua kelompok sandi dikenali', ref: 'butir 2–3' },
  A7: { label: 'Urutan kelompok sandi', ref: 'butir 3' },
  A8: { label: 'Kelompok wajib lengkap', ref: 'butir 3, A.5' },
  B1: { label: 'Format angin permukaan', ref: 'B.1–B.2, B.6–B.7' },
  B2: { label: 'Gust ≥ kecepatan rata-rata + 10 kt', ref: 'B.3' },
  B3: { label: 'Penggunaan VRB', ref: 'B.5' },
  B4: { label: 'Variasi arah angin (dddVddd)', ref: 'B.4, Tabel 2-2' },
  C1: { label: 'Pembulatan jarak pandang', ref: 'C.2' },
  C2: { label: 'Jarak pandang minimum/maksimum dan arahnya', ref: 'C.4–C.7' },
  C3: { label: 'Penggunaan CAVOK', ref: 'C.8' },
  D1: { label: 'Format & pembulatan RVR', ref: 'D.1–D.8' },
  D2: { label: 'RVR dilaporkan bila jarak pandang/RVR < 1.500 m', ref: 'D.1' },
  E1: { label: 'Sandi cuaca sesuai Tabel 4678', ref: 'E.2–E.4' },
  E2: { label: 'Jumlah & penggabungan kelompok cuaca', ref: 'E.1, E.7' },
  E3: { label: 'Cuaca sesuai jarak pandang', ref: 'Tabel 2-6' },
  F1: { label: 'Format awan / VV / NSC / NCD', ref: 'F.3, F.6–F.9' },
  F2: { label: 'Jumlah & urutan lapisan awan', ref: 'F.5–F.7' },
  F3: { label: 'Kriteria lapisan II (≥SCT) dan III (≥BKN)', ref: 'F.6' },
  F4: { label: 'Awan CB sesuai badai guntur / RMK', ref: 'F.5' },
  G1: { label: 'Suhu udara & titik embun', ref: 'G' },
  H1: { label: 'QNH', ref: 'H' },
  I1: { label: 'Cuaca yang telah berlangsung (RE)', ref: 'I.2–I.5' },
  I2: { label: 'Wind shear (WS)', ref: 'I.6–I.8' },
  J1: { label: 'Format TREND', ref: 'J.4 (1)' },
  J2: { label: 'Waktu TREND di dalam 2 jam', ref: 'J.1, J.4 (1.4–1.6)' },
  J3: { label: 'TREND memenuhi kriteria perubahan signifikan', ref: 'J.4 (2–5)' },
  S1: { label: 'Kriteria SPECI', ref: 'butir 4' },
  T1: { label: 'Kewajaran terhadap METAR sebelumnya', ref: 'pemeriksaan portal' },
};

const HOUR = 3600000;
const MINUTE = 60000;
const pad2 = (n) => String(n).padStart(2, '0');
const pad4 = (n) => String(n).padStart(4, '0');
const id = (n) => Number(n).toLocaleString('id-ID');
const fmtHm = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCHours())}.${pad2(d.getUTCMinutes())}`; };
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const WX_RE = /^([+-])?(VC)?(MI|BC|PR|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|PL|GR|GS|IC|UP)+|FG|BR|SA|DU|HZ|FU|VA|PO|SQ|FC|DS|SS)?$/;
const PRECIP = /(DZ|RA|SN|SG|PL|GR|GS|UP)/;
const VC_OK = new Set(['DS', 'SS', 'FG', 'FC', 'SH', 'PO', 'BLDU', 'BLSA', 'BLSN', 'TS', 'VA']);
const RE_OK = new Set(['FZDZ', 'FZRA', 'DZ', 'RA', 'SN', 'RASN', 'SNRA', 'SG', 'PL', 'SHRA', 'SHSN', 'SHGR', 'SHGS', 'BLSN', 'SS', 'DS', 'TSRA', 'TSSN', 'TSPL', 'TSGR', 'TSGS', 'TS', 'FC', 'VA', 'UP', 'FZUP', 'TSUP', 'SHUP']);
const AMOUNT_RANK = { FEW: 1, SCT: 2, BKN: 3, OVC: 4 };
const DIR_ID = { N: 'utara', NE: 'timur laut', E: 'timur', SE: 'tenggara', S: 'selatan', SW: 'barat daya', W: 'barat', NW: 'barat laut' };
// Urutan kelompok pada badan METAR (butir 3)
const RANK = { wind: 1, windvar: 2, vis: 3, cavok: 3, visdir: 4, rvr: 5, wx: 6, cloud: 7, vv: 7, nsc: 7, ncd: 7, badcloud: 7, temp: 8, qnh: 9, re: 10, ws: 11, sea: 12, rwystate: 13 };
const TREND_RANK = { wind: 1, vis: 2, cavok: 2, wx: 3, nsw: 3, cloud: 4, vv: 4, nsc: 4 };
const KEYWORDS = ['NOSIG', 'BECMG', 'TEMPO', 'CAVOK', 'AUTO', 'RMK'];

function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
const nearKeyword = (t) => (t.length >= 3 && /^[A-Z0-9]+$/.test(t) ? KEYWORDS.find((k) => t !== k && editDistance(t, k) === 1) : null);

/** Kelompok sandi METAR → jenis & nilai. */
function classify(t) {
  let m = t.match(/^(VRB|\d{3})(P?\d{2,3})(?:G(P?\d{2,3}))?KT$/);
  if (m) return { kind: 'wind', dir: m[1] === 'VRB' ? 'VRB' : Number(m[1]), ffRaw: m[2], gRaw: m[3] || null };
  if (/^\/{5}(KT)?$/.test(t)) return { kind: 'wind', missing: true };
  if (/^(VRB|\d{3})P?\d{2,3}(GP?\d{2,3})?(MPS|KMH)$/.test(t)) return { kind: 'wind', badUnit: true };
  m = t.match(/^(\d{3})V(\d{3})$/);
  if (m) return { kind: 'windvar', from: Number(m[1]), to: Number(m[2]) };
  if (t === 'CAVOK') return { kind: 'cavok' };
  m = t.match(/^(\d{4})(NDV)?$/);
  if (m) return { kind: 'vis', value: Number(m[1]), ndv: Boolean(m[2]) };
  if (t === '////') return { kind: 'vis', missing: true };
  m = t.match(/^(\d{4})(N|NE|E|SE|S|SW|W|NW)$/);
  if (m) return { kind: 'visdir', value: Number(m[1]), dir: m[2] };
  if (/^R\d{2}[LCR]?\/(\d{6}|[\d/]{4}\/\/|CLRD\/\/|CLRD\d{2})$/.test(t) || t === 'R/SNOCLO') return { kind: 'rwystate' };
  m = t.match(/^R(\d{2})([LCR]?)\/(?:([PM]?)(\d{4})(?:V([PM]?)(\d{4}))?([UDN])?|(\/{4}))$/);
  if (m) return m[8] ? { kind: 'rvr', rwy: m[1] + m[2], missing: true } : { kind: 'rvr', rwy: m[1] + m[2], sign: m[3], value: Number(m[4]), sign2: m[5] || '', value2: m[6] ? Number(m[6]) : null };
  if (t === 'NSW') return { kind: 'nsw' };
  if (t === 'NSC') return { kind: 'nsc' };
  if (t === 'NCD') return { kind: 'ncd' };
  if (['SKC', 'CLR'].includes(t)) return { kind: 'badcloud' };
  m = t.match(/^(FEW|SCT|BKN|OVC|\/\/\/)(\d{3}|\/\/\/)(CB|TCU|\/\/\/)?$/);
  if (m) return { kind: 'cloud', amt: m[1] === '///' ? null : m[1], h: m[2] === '///' ? null : Number(m[2]) * 100, type: m[3] === 'CB' || m[3] === 'TCU' ? m[3] : null, partial: t.includes('/') };
  m = t.match(/^VV(\d{3}|\/\/\/)$/);
  if (m) return { kind: 'vv', h: m[1] === '///' ? null : Number(m[1]) * 100 };
  m = t.match(/^(M?)(\d{2}|\/\/)\/(M?)(\d{2}|\/\/)$/);
  if (m) return { kind: 'temp', t: m[2] === '//' ? null : (m[1] ? -1 : 1) * Number(m[2]), td: m[4] === '//' ? null : (m[3] ? -1 : 1) * Number(m[4]) };
  m = t.match(/^Q(\d{4}|\/\/\/\/)$/);
  if (m) return { kind: 'qnh', value: m[1] === '////' ? null : Number(m[1]) };
  if (/^A\d{4}$/.test(t)) return { kind: 'qnh', inch: true };
  if (/^W(M?\d{2}|\/\/)\/(S[\d/]|H[\d/]{1,3})$/.test(t)) return { kind: 'sea' };
  if (t === '//') return { kind: 'wx', code: t, missing: true };
  m = t.match(/^RE([+-]?)([A-Z]{2,8}|\/\/)$/);
  if (m && (m[2] === '//' || WX_RE.test(m[2]))) return { kind: 're', inten: m[1], code: m[2] };
  if (/^[+-]?[A-Z]{2,9}$/.test(t)) {
    const w = t.match(WX_RE);
    if (w && (w[3] || w[4])) return { kind: 'wx', code: t, inten: w[1] || '', vc: Boolean(w[2]), desc: w[3] || '', phen: w[4] || '' };
  }
  return { kind: 'unknown' };
}

function unknownHint(t) {
  if (/KT$/.test(t)) return 'format angin: dddffKT, dddffGffKT, VRBffKT, atau 00000KT';
  if (/^R\d/.test(t)) return 'format RVR: R26/1200 atau R26/P2000';
  if (/^Q/.test(t)) return 'format QNH: Q diikuti 4 digit, mis. Q1010';
  if (/^M?\d+\/M?\d*$/.test(t)) return 'format suhu: 27/24';
  if (/^(FEW|SCT|BKN|OVC)/.test(t)) return 'format awan: 3 huruf jumlah + 3 digit tinggi, mis. SCT018 atau FEW015CB';
  if (/^\d{1,5}$/.test(t)) return 'jarak pandang ditulis 4 digit, mis. 0800 atau 9999';
  if (/^\d{3}V\d*$/.test(t)) return 'variasi arah: 3 digit V 3 digit, mis. 080V150';
  if (/^PROB\d*$/.test(t)) return 'PROB tidak dipakai pada TREND';
  return '';
}

function makeCollector() {
  const issues = [];
  const ran = new Set();
  return {
    issues,
    ran,
    check: (...rules) => rules.forEach((r) => ran.add(r)),
    add(level, rule, message, tokens = [], extra = {}) {
      ran.add(rule);
      issues.push({ level, rule, ref: RULES[rule].ref, message, tokens: tokens.filter((x) => x != null), ...extra });
    },
  };
}

const newState = () => ({ wind: null, windVar: null, vis: null, visMin: null, cavok: false, rvr: [], wx: [], clouds: [], vv: null, vvMissing: false, nsc: false, ncd: false, temp: null, qnh: null, re: [], ws: [] });
const visStep = (v) => (v < 800 ? 50 : v < 5000 ? 100 : 1000);
const rvrStep = (v) => (v < 400 ? 25 : v <= 800 ? 50 : 100);
const fmtVis = (v) => (v == null ? '-' : v >= 9999 ? '≥10 km' : `${id(v)} m`);
const fmtFt = (h) => (h === Infinity ? 'tanpa BKN/OVC' : `${id(h)} ft`);

// ── Pemeriksaan satu kelompok (dipakai badan METAR dan TREND) ───────────────────────────────
function checkWind(c, tk, C) {
  C.check('B1', 'B2', 'B3');
  if (c.badUnit) { C.add('error', 'B1', `Satuan angin memakai KT (knot): "${tk.text}".`, [tk.i]); return null; }
  const num = (s) => Number(String(s).replace('P', ''));
  const ff = num(c.ffRaw);
  const g = c.gRaw ? num(c.gRaw) : null;
  if (typeof c.dir === 'number') {
    if (c.dir > 360 || c.dir % 10) C.add('error', 'B1', `Arah angin ${String(c.dir).padStart(3, '0')} harus kelipatan 10° dan tidak lebih dari 360°.`, [tk.i]);
    if (c.dir === 0 && ff > 0) C.add('error', 'B1', 'Arah 000 hanya untuk angin tenang (00000KT); arah utara ditulis 360.', [tk.i]);
    if (c.dir !== 0 && ff === 0) C.add('error', 'B1', 'Kecepatan kurang dari 1 kt ditulis 00000KT.', [tk.i], { suggestion: { token: tk.i, replace: '00000KT' } });
  } else if (ff === 0) C.add('error', 'B1', 'Angin tenang ditulis 00000KT, bukan VRB00KT.', [tk.i], { suggestion: { token: tk.i, replace: '00000KT' } });
  else if (ff >= 3) C.add('warning', 'B3', `VRB dengan kecepatan ${ff} kt hanya bila arah bervariasi 180° atau lebih (mis. saat badai guntur). Bila tidak, tulis arah rata-ratanya.`, [tk.i]);
  [c.ffRaw, c.gRaw].filter(Boolean).forEach((s) => {
    const p = s.startsWith('P');
    if ((!p && s.length === 3) || (p && num(s) !== 99)) C.add('error', 'B1', 'Kecepatan ditulis 2 digit; 100 kt atau lebih ditulis P99KT.', [tk.i]);
  });
  if (g != null && g - ff < 10) C.add('error', 'B2', `Gust ${g} kt kurang dari kecepatan rata-rata + 10 kt (${ff + 10} kt); hapus G${pad2(g)}.`, [tk.i], { suggestion: { token: tk.i, replace: tk.text.replace(/G\d+/, '') } });
  return { dir: c.dir, ff, gust: g, tk: tk.i };
}

function checkVisStep(value, tk, C, suffix = '') {
  C.check('C1');
  if (value === 9999) return;
  const step = visStep(value);
  if (value % step) {
    const r = pad4(Math.floor(value / step) * step) + suffix;
    C.add('error', 'C1', `Jarak pandang ${tk.text} dibulatkan ke bawah kelipatan ${id(step)} m → ${r}.`, [tk.i], { suggestion: { token: tk.i, replace: r } });
  }
}

function checkWx(c, tk, C, { auto = false } = {}) {
  C.check('E1', 'E2');
  const { inten, vc, desc, phen } = c;
  const precip = PRECIP.test(phen);
  const err = (msg, extra) => C.add('error', 'E1', msg, [tk.i], extra);
  if (vc) {
    if (inten) err(`VC tidak memakai penunjuk intensitas: "${tk.text}".`);
    if (!VC_OK.has(desc + phen)) err(`VC hanya untuk TS, SH, FG, FC, PO, DS, SS, VA, atau BLDU/BLSA/BLSN: "${tk.text}".`);
    return;
  }
  if (inten && !precip && !(['DS', 'SS'].includes(phen) && inten === '+') && !(phen === 'FC' && inten === '+')) {
    if (desc === 'TS' && !phen) err(`TS tanpa presipitasi tidak memakai intensitas: tulis TS, atau ${inten}TSRA bila disertai hujan.`, { suggestion: { token: tk.i, replace: 'TS' } });
    else err(`Intensitas "${inten}" hanya untuk presipitasi, +DS, +SS, dan +FC: "${tk.text}".`);
  }
  if (['MI', 'BC', 'PR'].includes(desc) && phen !== 'FG') err(`${desc} hanya untuk FG: "${tk.text}".`);
  if (['DR', 'BL'].includes(desc) && !['DU', 'SA', 'SN'].includes(phen)) err(`${desc} hanya untuk DU, SA, atau SN: "${tk.text}".`);
  if (desc === 'FZ' && !/^(FG|DZ|RA|UP|DZRA|RADZ)$/.test(phen)) err(`FZ hanya untuk FG, DZ, RA, atau UP: "${tk.text}".`);
  if (desc === 'SH' && !precip) err(`SH harus diikuti presipitasi (mis. SHRA), atau VCSH bila di sekitar bandara: "${tk.text}".`);
  if (desc === 'TS' && phen && !precip) err(`TS hanya digabung dengan presipitasi: "${tk.text}".`);
  if (phen.includes('UP') && !auto) err('UP hanya untuk pengamatan otomatis (AUTO).');
}

function checkClouds(st, tokens, C, { auto = false, where = '' } = {}) {
  const layers = st.clouds;
  const at = where ? ` (${where})` : '';
  if (st.vv != null || st.vvMissing) {
    if (layers.length) C.add('error', 'F1', `VV menggantikan kelompok awan; jangan ditulis bersama${at}.`, tokens);
    return;
  }
  if ((st.nsc || st.ncd) && layers.length) C.add('error', 'F1', `${st.nsc ? 'NSC' : 'NCD'} tidak boleh bersama kelompok awan lain${at}.`, tokens);
  if (!layers.length) return;
  C.check('F1', 'F2', 'F3');
  const plain = layers.filter((c) => !c.type);
  if (plain.length > 3) C.add('error', 'F2', `Maksimal 3 lapisan awan, ditambah lapisan CB/TCU${at}.`, layers.map((c) => c.tk));
  for (let k = 1; k < layers.length; k += 1) {
    if (layers[k].h != null && layers[k - 1].h != null && layers[k].h < layers[k - 1].h) {
      C.add('error', 'F2', `Lapisan awan ditulis dari yang terendah ke tertinggi${at}.`, [layers[k - 1].tk, layers[k].tk], { suggestion: { swap: [layers[k - 1].tk, layers[k].tk] } });
      break;
    }
  }
  layers.forEach((c) => {
    if (c.h != null && c.h > 10000 && c.h % 1000) C.add('error', 'F1', 'Tinggi awan di atas 10.000 ft dibulatkan ke bawah kelipatan 1.000 ft.', [c.tk]);
    if (!auto && !c.type && c.h != null && c.h >= 5000) C.add('info', 'F1', `Awan ${c.amt || ''} ${id(c.h)} ft bukan awan signifikan (dasar 5.000 ft atau lebih, bukan CB/TCU), kecuali di bawah ketinggian minimum sektor.`, [c.tk]);
  });
  if (plain[1]?.amt === 'FEW') C.add('warning', 'F3', `Lapisan kedua harus lebih dari 2 okta (SCT/BKN/OVC), bukan FEW${at}.`, [plain[1].tk]);
  if (plain[2]?.amt && AMOUNT_RANK[plain[2].amt] < 3) C.add('warning', 'F3', `Lapisan ketiga harus lebih dari 4 okta (BKN/OVC)${at}.`, [plain[2].tk]);
  const cb = layers.find((c) => c.type === 'CB');
  const tcu = layers.find((c) => c.type === 'TCU' && cb && c.h === cb.h);
  if (tcu) C.add('error', 'F2', 'CB dan TCU dengan tinggi dasar sama dilaporkan sebagai satu lapisan CB (jumlahnya digabung).', [cb.tk, tcu.tk]);
}

// ── Perbandingan dua kondisi (kriteria SPECI butir 4 dan kriteria TREND J.4) ────────────────
const LIMITS = {
  speci: { vis: [800, 1500, 3000, 5000], ceiling: [100, 200, 500, 1000, 1500], vv: [100, 200, 500, 1000], rvr: [50, 175, 300, 550, 800] },
  trend: { vis: [150, 350, 600, 800, 1500, 3000, 5000], ceiling: [100, 200, 300, 500, 1000, 1500], vv: [100, 200, 500, 1000], rvr: [] },
};
// "mencapai atau melewati": membaik bila naik sampai ≥ batas, memburuk bila turun sampai ≤ batas
const crossed = (a, b, limits) => limits.filter((t) => (a < t && b >= t) || (a > t && b <= t));
const ceilingOf = (s) => Math.min(Infinity, ...s.clouds.filter((c) => (c.amt === 'BKN' || c.amt === 'OVC') && c.h != null).map((c) => c.h));
const hasCloudInfo = (s) => s.cavok || s.nsc || s.ncd || s.clouds.length > 0;

/** Fenomena yang berpengaruh pada kriteria: nama → tingkat (perubahan tingkat = perubahan intensitas). */
function wxMap(codes) {
  const m = new Map();
  codes.forEach((code) => {
    const w = code.match(WX_RE);
    if (!w || w[2]) return;
    const [, inten, , desc = '', phen = ''] = w;
    const precip = PRECIP.test(phen);
    const lvl = inten === '-' ? 'ringan' : inten === '+' ? 'lebat' : 'sedang';
    if (desc === 'TS') m.set('badai guntur (TS)', '');
    if (precip && desc === 'FZ') m.set('presipitasi beku', lvl);
    else if (precip && lvl !== 'ringan') m.set('presipitasi sedang/lebat', lvl);
    if (['DS', 'SS', 'FC'].includes(phen)) m.set({ DS: 'badai debu', SS: 'badai pasir', FC: 'funnel cloud' }[phen], inten || '');
    if (phen === 'SQ') m.set('squall', '');
    if (desc === 'FZ' && phen === 'FG') m.set('kabut beku', '');
    if (desc === 'DR' || desc === 'BL') m.set(`${desc}${phen}`, '');
  });
  return m;
}

/** Alasan perubahan signifikan dari kondisi a ke b. parts: unsur yang dibandingkan. */
function significantChanges(a, b, mode, parts = ['wind', 'vis', 'rvr', 'wx', 'cloud']) {
  const L = LIMITS[mode];
  const out = [];
  if (parts.includes('wind') && a.wind && b.wind) {
    const { ff: fa } = a.wind; const { ff: fb } = b.wind;
    if (typeof a.wind.dir === 'number' && typeof b.wind.dir === 'number' && Math.max(fa, fb) >= 10 && Math.min(fa, fb) > 0) {
      const raw = Math.abs(a.wind.dir - b.wind.dir);
      const d = Math.min(raw, 360 - raw);
      if (d >= 60) out.push(`arah angin berubah ${d}° dengan kecepatan ≥10 kt`);
    }
    if (Math.abs(fa - fb) >= 10) out.push(`kecepatan angin berubah ${Math.abs(fa - fb)} kt`);
    const gust = (b.wind.gust || fb) - (a.wind.gust || fa);
    if (b.wind.gust && gust >= 10 && Math.max(fa, fb) >= 15) out.push(`gust meningkat ${gust} kt dengan kecepatan ≥15 kt`);
  }
  if (parts.includes('vis') && a.vis != null && b.vis != null) {
    const x = crossed(a.vis, b.vis, L.vis);
    if (x.length) out.push(`jarak pandang ${fmtVis(a.vis)} → ${fmtVis(b.vis)} mencapai/melewati ${x.map(id).join(', ')} m`);
  }
  if (parts.includes('rvr')) {
    a.rvr.forEach((r) => {
      const q = b.rvr.find((z) => z.rwy === r.rwy);
      const x = q ? crossed(r.value, q.value, L.rvr) : [];
      if (x.length) out.push(`RVR runway ${r.rwy} ${id(r.value)} → ${id(q.value)} m mencapai/melewati ${x.map(id).join(', ')} m`);
    });
  }
  if (parts.includes('wx')) {
    const A = wxMap(a.wx); const B = wxMap(b.wx);
    B.forEach((v, k) => { if (!A.has(k)) out.push(`mulai ${k}`); else if (A.get(k) !== v) out.push(`intensitas ${k} berubah ${A.get(k) || 'sedang'} → ${v || 'sedang'}`); });
    A.forEach((v, k) => { if (!B.has(k)) out.push(`${k} berhenti`); });
  }
  if (parts.includes('cloud')) {
    if (a.vv != null && b.vv != null) {
      const x = crossed(a.vv, b.vv, L.vv);
      if (x.length) out.push(`vertical visibility ${fmtFt(a.vv)} → ${fmtFt(b.vv)} mencapai/melewati ${x.map(id).join(', ')} ft`);
    } else if (hasCloudInfo(a) && hasCloudInfo(b)) {
      const ca = ceilingOf(a); const cb = ceilingOf(b);
      const x = crossed(ca, cb, L.ceiling);
      // Awan BKN/OVC yang baru muncul/hilang dinilai lewat perubahan jumlah di bawah 1.500 ft.
      if (Number.isFinite(ca) && Number.isFinite(cb) && x.length) out.push(`dasar awan BKN/OVC ${fmtFt(ca)} → ${fmtFt(cb)} mencapai/melewati ${x.map(id).join(', ')} ft`);
      else if ((ca < 1500) !== (cb < 1500)) out.push(cb < 1500 ? 'awan di bawah 1.500 ft menjadi BKN/OVC' : 'BKN/OVC di bawah 1.500 ft menjadi SCT atau kurang');
    } else if (a.vv != null || b.vv != null) out.push(b.vv != null ? 'langit menjadi kabur (VV)' : 'langit tidak lagi kabur (VV hilang)');
  }
  return out;
}

// ── TREND ───────────────────────────────────────────────────────────────────────────────────
/** GGgg → epoch ms terdekat pada/sesudah waktu pengamatan (toleransi 1 jam ke belakang). */
function resolveTrendTime(hhmm, obsMs) {
  const h = Number(hhmm.slice(0, 2)); const mi = Number(hhmm.slice(2));
  if (h > 24 || mi > 59 || (h === 24 && mi > 0)) return null;
  const d = new Date(obsMs);
  let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, mi);
  if (t < obsMs - HOUR) t += 24 * HOUR;
  return t;
}

function parseTrend(tokens, base, obsMs, C) {
  const groups = [];
  let g = null;
  tokens.forEach((tk) => {
    if (tk.text === 'BECMG' || tk.text === 'TEMPO') { g = { kind: tk.text, head: tk, times: [], body: [] }; groups.push(g); tk.role = 'change'; return; }
    if (tk.text === 'NOSIG') { groups.push({ kind: 'NOSIG', head: tk, times: [], body: [] }); g = null; tk.role = 'change'; return; }
    const tm = tk.text.match(/^(FM|TL|AT)(\d{4})$/);
    if (g && tm) { g.times.push({ code: tm[1], hhmm: tm[2], tk }); tk.role = 'time'; return; }
    if (g) { g.body.push(tk); return; }
    C.add('error', 'J1', `"${tk.text}" tidak boleh ditulis setelah NOSIG.`, [tk.i], { suggestion: { remove: [tk.i] } });
  });
  C.check('J1');
  if (groups.some((x) => x.kind === 'NOSIG') && groups.length > 1) C.add('error', 'J1', 'NOSIG tidak ditulis bersama BECMG/TEMPO.', groups.map((x) => x.head.i));

  return groups.map((grp) => {
    if (grp.kind === 'NOSIG') return { kind: 'NOSIG', label: 'NOSIG', text: '', startMs: null, endMs: null, reasons: [] };
    const st = newState();
    const parts = new Set();
    let maxRank = 0; let maxTok = null;
    const cloudTk = [];
    const where = grp.kind;
    grp.body.forEach((tk) => {
      const c = classify(tk.text);
      tk.role = c.kind;
      const rank = TREND_RANK[c.kind];
      if (!rank || c.missing) {
        const hint = c.kind === 'unknown' ? unknownHint(tk.text) : 'TREND hanya memuat angin, jarak pandang, cuaca, dan awan';
        C.add('error', 'J1', `"${tk.text}" tidak dikenal pada TREND${hint ? ` (${hint})` : ''}.`, [tk.i]);
        return;
      }
      if (rank < maxRank) C.add('error', 'J1', `Urutan TREND salah: "${tk.text}" ditulis sebelum "${maxTok.text}" (angin, jarak pandang, cuaca, awan).`, [maxTok.i, tk.i], tk.i === maxTok.i + 1 ? { suggestion: { swap: [maxTok.i, tk.i] } } : {});
      else { maxRank = rank; maxTok = tk; }
      if (c.kind === 'wind') { st.wind = checkWind(c, tk, C); parts.add('wind'); }
      if (c.kind === 'vis') { checkVisStep(c.value, tk, C); st.vis = c.value; parts.add('vis'); }
      if (c.kind === 'cavok') { st.cavok = true; st.vis = 9999; ['vis', 'wx', 'cloud'].forEach((p) => parts.add(p)); }
      if (c.kind === 'wx') { checkWx(c, tk, C); st.wx.push(c.code); parts.add('wx'); }
      if (c.kind === 'nsw') parts.add('wx');
      if (c.kind === 'cloud') { st.clouds.push({ amt: c.amt, h: c.h, type: c.type, tk: tk.i }); cloudTk.push(tk.i); parts.add('cloud'); }
      if (c.kind === 'nsc') { st.nsc = true; parts.add('cloud'); }
      if (c.kind === 'vv') { st.vv = c.h; parts.add('cloud'); }
    });
    checkClouds(st, cloudTk, C, { where });
    if (st.wx.length > 3) C.add('error', 'E2', `Maksimal 3 fenomena cuaca pada ${where}.`, [grp.head.i]);
    if (!grp.body.length) C.add('error', 'J1', `${where} harus diikuti unsur cuaca yang diprakirakan berubah.`, [grp.head.i]);

    // Waktu
    let startMs = null; let endMs = null;
    if (obsMs != null) {
      C.check('J2');
      const limit = obsMs + 2 * HOUR;
      startMs = obsMs; endMs = limit;
      const codes = grp.times.map((x) => x.code);
      if (where === 'TEMPO' && codes.includes('AT')) C.add('error', 'J1', 'TEMPO memakai FM dan/atau TL, bukan AT.', grp.times.map((x) => x.tk.i));
      if (codes.includes('AT') && codes.length > 1) C.add('error', 'J1', 'AT tidak digabung dengan FM/TL.', grp.times.map((x) => x.tk.i));
      if (new Set(codes).size < codes.length) C.add('error', 'J1', 'Kelompok waktu ganda pada TREND.', grp.times.map((x) => x.tk.i));
      grp.times.forEach((x) => {
        const ms = resolveTrendTime(x.hhmm, obsMs);
        if (ms == null) { C.add('error', 'J2', `Waktu "${x.tk.text}" tidak valid.`, [x.tk.i]); return; }
        if (x.code === 'TL' && x.hhmm === '0000') C.add('error', 'J2', 'Tengah malam pada TL ditulis 2400.', [x.tk.i], { suggestion: { token: x.tk.i, replace: 'TL2400' } });
        if (x.code !== 'TL' && x.hhmm === '2400') C.add('error', 'J2', `Tengah malam pada ${x.code} ditulis 0000.`, [x.tk.i], { suggestion: { token: x.tk.i, replace: `${x.code}0000` } });
        if (ms < obsMs || ms > limit) C.add('error', 'J2', `${x.tk.text} di luar masa berlaku TREND (${fmtHm(obsMs)}–${fmtHm(limit)} UTC).`, [x.tk.i]);
        else if (x.code === 'FM' && ms === obsMs) C.add('info', 'J2', `${x.tk.text} sama dengan awal TREND; FM boleh dihilangkan.`, [x.tk.i]);
        else if (x.code === 'TL' && ms === limit) C.add('info', 'J2', `${x.tk.text} sama dengan akhir TREND; TL boleh dihilangkan.`, [x.tk.i]);
        if (x.code === 'FM' || x.code === 'AT') startMs = ms;
        if (x.code === 'TL') endMs = ms;
      });
      if (startMs >= endMs && !codes.includes('AT')) C.add('error', 'J2', 'Waktu FM harus sebelum TL.', grp.times.map((x) => x.tk.i));
    }
    C.check('J3');
    const reasons = grp.body.length ? significantChanges(base, st, 'trend', [...parts]) : [];
    if (grp.body.length && !reasons.length && base.wind) {
      C.add('warning', 'J3', `Isi ${where} tidak memenuhi kriteria perubahan signifikan dari kondisi saat ini; bila tidak ada yang lain, pakai NOSIG.`, [grp.head.i, ...grp.body.map((x) => x.i)]);
    }
    const label = [where, ...grp.times.map((x) => x.tk.text)].join(' ');
    return { kind: where, label, text: grp.body.map((x) => x.text).join(' '), startMs, endMs, reasons, times: grp.times.map((x) => ({ code: x.code, hhmm: x.hhmm })) };
  });
}

// ── Validasi utama ──────────────────────────────────────────────────────────────────────────
/**
 * @param {string} raw   sandi METAR/SPECI (boleh diawali heading GTS)
 * @param {object} opts  { nowMs, refMs (acuan bulan DDHHmm) }
 */
function validateMetar(raw, opts = {}) {
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const refMs = Number.isFinite(opts.refMs) ? opts.refMs : nowMs;
  const C = makeCollector();
  const all = tokenize(raw);
  const result = { tokens: all, issues: C.issues, trend: [], parsed: null, normalized: '', translation: '', bulletin: null };
  if (!all.length) return finalize(result, C);

  // Heading GTS sebelum METAR/SPECI, dan laporan lain sesudah "=" pertama, tidak diperiksa.
  let begin = all.findIndex((t) => t.text === 'METAR' || t.text === 'SPECI');
  if (begin < 0) {
    const near = all[0].text.length > 3 && ['METAR', 'SPECI'].find((k) => editDistance(all[0].text, k) === 1);
    C.add('error', 'A1', 'Sandi harus diawali METAR atau SPECI.', [0], near ? { suggestion: { token: 0, replace: near } } : {});
    begin = 0;
  }
  all.slice(0, begin).forEach((t) => { t.role = 'header'; });
  let eq = all.findIndex((t, k) => k >= begin && t.hasEq);
  if (eq < 0) eq = all.length - 1;
  const rest = all.slice(eq + 1);
  rest.forEach((t) => { t.role = 'header'; });
  if (rest.length) C.add('info', 'A5', 'Hanya sandi pertama yang diperiksa; tulisan sesudah tanda "=" diabaikan.', []);
  const toks = all.slice(begin, eq + 1);

  // A. Identifikasi
  C.check('A1', 'A5', 'A6');
  let p = 0;
  const jenis = toks[0].text === 'SPECI' ? 'SPECI' : 'METAR';
  toks[0].role = 'ident'; p = 1;
  let cor = false;
  if (toks[p]?.text === 'COR') { cor = true; toks[p].role = 'ident'; p += 1; }
  let icao = '';
  if (/^[A-Z]{4}$/.test(toks[p]?.text || '') && !KEYWORDS.includes(toks[p].text)) {
    icao = toks[p].text; toks[p].role = 'ident';
    C.check('A2');
    if (!AERODROME_BY_ICAO[icao]) C.add('warning', 'A2', `${icao} bukan bandara yang terdaftar untuk NTT di portal; periksa indikator lokasi.`, [toks[p].i]);
    p += 1;
  } else C.add('error', 'A1', 'Indikator lokasi (4 huruf, mis. WATT) belum ada setelah METAR/SPECI.', [toks[Math.min(p, toks.length - 1)].i]);
  const corLate = () => {
    if (toks[p]?.text !== 'COR') return;
    toks[p].role = 'ident';
    C.add('error', 'A1', cor ? 'COR ditulis dua kali.' : `COR ditulis tepat setelah ${jenis}: "${jenis} COR ${icao || 'WATT'} …".`, [toks[p].i], { suggestion: cor ? { remove: [toks[p].i] } : { moveCor: toks[p].i } });
    cor = true; p += 1;
  };
  corLate();
  let obsMs = null;
  const tm = (toks[p]?.text || '').match(/^(\d{2})(\d{2})(\d{2})Z$/);
  if (tm) {
    toks[p].role = 'time';
    const [d, h, mi] = tm.slice(1).map(Number);
    if (d < 1 || d > 31 || h > 23 || mi > 59) C.add('error', 'A1', `Waktu pengamatan ${toks[p].text} tidak valid (DDHHmmZ).`, [toks[p].i]);
    else obsMs = resolveDdhh(d, h, mi, refMs);
    C.check('A3');
    if (obsMs != null) {
      const slot = mi === 0 || mi === 30;
      if (jenis === 'METAR' && !slot) C.add('warning', 'A3', `METAR rutin dibuat menit 00 dan 30; menit ${pad2(mi)} biasanya untuk SPECI.`, [toks[p].i]);
      if (jenis === 'SPECI' && slot) C.add('info', 'A3', `Menit ${pad2(mi)} adalah jadwal METAR rutin; SPECI tidak diperlukan bila METAR jam ini dibuat (WMO-782).`, [toks[p].i]);
      if (obsMs > nowMs + 10 * MINUTE) C.add('warning', 'A3', `Waktu pengamatan ${fmtHm(obsMs)} UTC belum terjadi (sekarang ${fmtHm(nowMs)} UTC).`, [toks[p].i]);
    }
    p += 1;
  } else {
    const t = toks[p];
    const loose = (t?.text || '').match(/^(\d{6})$/);
    C.add('error', 'A1', 'Waktu pengamatan harus DDHHmmZ, mis. 240000Z.', [t ? t.i : toks[toks.length - 1].i], loose ? { suggestion: { token: t.i, replace: `${loose[1]}Z` } } : {});
    if (/^\d+Z?$/.test(t?.text || '')) { t.role = 'time'; p += 1; }
  }
  corLate();
  let auto = false; let nil = false;
  if (toks[p]?.text === 'AUTO') { auto = true; toks[p].role = 'ident'; C.check('A4'); p += 1; }
  if (toks[p]?.text === 'NIL') {
    nil = true; toks[p].role = 'ident'; C.check('A4');
    if (toks.length > p + 1) C.add('error', 'A4', 'Setelah NIL tidak ada kelompok lain.', toks.slice(p + 1).map((t) => t.i));
  }
  const last = toks[toks.length - 1];
  if (!last.hasEq) C.add('error', 'A5', 'Sandi belum diakhiri tanda "=".', [last.i], { suggestion: { appendEq: true } });

  const st = newState();
  result.state = st;
  result.parsed = { jenis, cor, auto, nil, icao, obsMs };
  if (nil) return finalize(result, C);

  // RMK: teks bebas
  const rmkAt = toks.findIndex((t, k) => k >= p && t.text === 'RMK');
  const rmk = rmkAt >= 0 ? toks.slice(rmkAt) : [];
  rmk.forEach((t) => { t.role = 'header'; });
  const body = toks.slice(p, rmkAt >= 0 ? rmkAt : undefined);

  // Salah ketik kata kunci (BOSIG, NOSG, …) dibaca sebagai kata kunci terdekat agar kelompok berikutnya tetap terbaca.
  body.forEach((t) => {
    if (classify(t.text).kind !== 'unknown' || ['NOSIG', 'BECMG', 'TEMPO', 'WS', 'ALL', 'RWY'].includes(t.text) || /^(FM|TL|AT)\d{4}$/.test(t.text)) return;
    const k = nearKeyword(t.text);
    if (k) {
      C.add('error', 'A6', `"${t.text}" tidak dikenal; mungkin maksudnya ${k}.`, [t.i], { suggestion: { token: t.i, replace: k } });
      t.asText = t.text; t.text = k; t.fixed = true;
    }
  });
  const trendAt = body.findIndex((t) => ['NOSIG', 'BECMG', 'TEMPO'].includes(t.text));
  const main = trendAt >= 0 ? body.slice(0, trendAt) : body;
  const trend = trendAt >= 0 ? body.slice(trendAt) : [];

  // B–I. Badan METAR
  C.check('A7', 'A8');
  let maxRank = 0; let maxTok = null;
  const seen = {};
  const cloudTk = []; const wxTk = []; const visdir = [];
  for (let k = 0; k < main.length; k += 1) {
    const tk = main[k];
    let c = classify(tk.text);
    if (tk.text === 'WS') {
      C.check('I2');
      const a = main[k + 1]?.text || ''; const b = main[k + 2]?.text || '';
      if (a === 'ALL' && b === 'RWY') { st.ws.push('ALL RWY'); [tk, main[k + 1], main[k + 2]].forEach((x) => { x.role = 'ws'; }); k += 2; }
      else if (/^R\d{2}[LCR]?$/.test(a)) { st.ws.push(a); [tk, main[k + 1]].forEach((x) => { x.role = 'ws'; }); k += 1; }
      else C.add('error', 'I2', 'WS harus diikuti runway (mis. WS R26) atau WS ALL RWY.', [tk.i]);
      c = { kind: 'ws' };
    }
    tk.role = tk.role || c.kind;
    if (c.kind === 'unknown' || c.kind === 'nsw') {
      const hint = c.kind === 'nsw' ? 'NSW hanya dipakai pada TREND' : unknownHint(tk.text);
      const joined = tk.text.match(/^(\d{4})((?:[+-]?(?:TS|SH)?(?:RA|DZ)|BR|HZ|FG|FU))$/);
      C.add('error', 'A6', `"${tk.text}" bukan kelompok sandi METAR yang dikenal${hint ? ` — ${hint}` : ''}.`, [tk.i], joined ? { suggestion: { token: tk.i, replace: `${joined[1]} ${joined[2]}` } } : {});
      continue;
    }
    const rank = RANK[c.kind];
    if (rank < maxRank) {
      C.add('error', 'A7', `Urutan salah: "${tk.text}" ditulis sebelum "${maxTok.text}".`, [maxTok.i, tk.i], tk.i === maxTok.i + 1 ? { suggestion: { swap: [maxTok.i, tk.i] } } : {});
    } else { maxRank = rank; maxTok = tk; }
    const dup = ['wind', 'windvar', 'vis', 'cavok', 'temp', 'qnh'].includes(c.kind) && seen[c.kind];
    if (dup) { C.add('error', 'A7', `Kelompok "${tk.text}" ganda (sudah ada "${seen[c.kind].text}").`, [seen[c.kind].i, tk.i]); continue; }
    seen[c.kind] = seen[c.kind] || tk;
    if ((c.missing || c.partial) && !auto) C.add('warning', 'A4', `Tanda "/" pada "${tk.text}" berarti data tidak tersedia; umumnya hanya pada METAR AUTO atau saat alat rusak.`, [tk.i]);

    switch (c.kind) {
      case 'wind': if (!c.missing) st.wind = checkWind(c, tk, C); break;
      case 'windvar': st.windVar = { from: c.from, to: c.to, tk: tk.i }; break;
      case 'cavok': st.cavok = true; st.vis = 9999; C.check('C3'); break;
      case 'vis':
        if (c.missing) break;
        checkVisStep(c.value, tk, C, c.ndv ? 'NDV' : '');
        st.vis = c.value; st.visTk = tk.i;
        break;
      case 'visdir': C.check('C2'); checkVisStep(c.value, tk, C, c.dir); visdir.push({ value: c.value, dir: c.dir, tk: tk.i }); break;
      case 'rvr': {
        C.check('D1', 'D2');
        const n = Number(c.rwy.slice(0, 2));
        if (n < 1 || n > 36) C.add('error', 'D1', `Nomor runway ${c.rwy} tidak valid (01–36).`, [tk.i]);
        else if (icao === 'WATT' && ![7, 8, 25, 26].includes(n)) C.add('warning', 'D1', `Runway ${c.rwy} tidak dikenal untuk WATT (08/26).`, [tk.i]);
        if (c.missing) break;
        [[c.sign, c.value], [c.sign2, c.value2]].forEach(([sg, v]) => {
          if (v == null) return;
          if (v > 2000 || (sg === 'P' && v !== 2000)) C.add('warning', 'D1', `Batas atas RVR 2.000 m: nilai lebih besar ditulis R${c.rwy}/P2000.`, [tk.i], c.value2 == null ? { suggestion: { token: tk.i, replace: `R${c.rwy}/P2000` } } : {});
          else if (v % rvrStep(v)) {
            const r = Math.floor(v / rvrStep(v)) * rvrStep(v);
            C.add('error', 'D1', `RVR ${pad4(v)} dibulatkan ke bawah kelipatan ${rvrStep(v)} m → ${pad4(r)}.`, [tk.i], { suggestion: { token: tk.i, replace: tk.text.replace(pad4(v), pad4(r)) } });
          }
        });
        st.rvr.push({ rwy: c.rwy, value: c.sign === 'P' ? Math.max(c.value, 2001) : c.value, sign: c.sign, tk: tk.i });
        break;
      }
      case 'wx':
        if (c.missing) break;
        checkWx(c, tk, C, { auto });
        st.wx.push(c.code); wxTk.push(tk.i);
        break;
      case 'cloud': st.clouds.push({ amt: c.amt, h: c.h, type: c.type, tk: tk.i }); cloudTk.push(tk.i); break;
      case 'vv': C.check('F1'); if (c.h == null) st.vvMissing = true; st.vv = c.h; cloudTk.push(tk.i); break;
      case 'nsc': C.check('F1'); st.nsc = true; cloudTk.push(tk.i); break;
      case 'ncd':
        st.ncd = true; cloudTk.push(tk.i); C.check('F1');
        if (!auto) C.add('error', 'F1', 'NCD hanya untuk pengamatan otomatis (AUTO). Pengamatan manual memakai NSC, atau CAVOK bila syaratnya terpenuhi.', [tk.i]);
        break;
      case 'badcloud': cloudTk.push(tk.i); C.add('error', 'F1', `"${tk.text}" tidak dipakai; gunakan NSC atau CAVOK.`, [tk.i]); break;
      case 'temp': {
        C.check('G1');
        st.temp = { t: c.t, td: c.td, tk: tk.i };
        if (c.t != null && c.td != null && c.td > c.t) C.add('error', 'G1', `Titik embun ${c.td}°C tidak mungkin lebih tinggi dari suhu udara ${c.t}°C.`, [tk.i]);
        if (c.t != null && (c.t < 5 || c.t > 42)) C.add('warning', 'G1', `Suhu ${c.t}°C tidak wajar untuk NTT; periksa kembali.`, [tk.i]);
        break;
      }
      case 'qnh':
        C.check('H1');
        if (c.inch) { C.add('error', 'H1', 'Indonesia memakai QNH dalam hPa: Q diikuti 4 digit, mis. Q1010.', [tk.i]); break; }
        if (c.value == null) break;
        st.qnh = { value: c.value, tk: tk.i };
        if (c.value < 850 || c.value > 1100) C.add('error', 'H1', `QNH ${c.value} hPa tidak valid.`, [tk.i]);
        else if (c.value < 995 || c.value > 1025) C.add('warning', 'H1', `QNH ${c.value} hPa tidak wajar untuk NTT; periksa kembali.`, [tk.i]);
        break;
      case 're':
        C.check('I1');
        if (c.inten) C.add('error', 'I1', `RE tidak memakai intensitas: "${tk.text}".`, [tk.i], { suggestion: { token: tk.i, replace: `RE${c.code}` } });
        if (c.code !== '//' && !RE_OK.has(c.code)) C.add('error', 'I1', `"${tk.text}" tidak ada di daftar cuaca yang telah berlangsung (Tabel 2-10).`, [tk.i]);
        st.re.push({ code: c.code, tk: tk.i });
        break;
      default:
    }
  }

  // C.6: jarak pandang minimum + maksimum beserta arahnya boleh ditulis tanpa jarak pandang umum
  const minMax = st.vis == null && visdir.length === 2;
  if (minMax) {
    st.vis = visdir[0].value; st.visTk = visdir[0].tk;
    if (!(visdir[0].value < 1500 && visdir[1].value > 5000)) C.add('warning', 'C2', 'Bentuk minimum + maksimum dipakai bila minimumnya < 1.500 m dan arah lain > 5.000 m.', visdir.map((x) => x.tk));
  }

  // Kelompok wajib
  const need = [];
  if (!seen.wind) need.push('angin');
  if (!seen.vis && !seen.cavok && !minMax) need.push('jarak pandang');
  if (!st.cavok && !cloudTk.length) need.push('awan (atau NSC)');
  if (!seen.temp) need.push('suhu/titik embun');
  if (!seen.qnh) need.push('QNH');
  if (need.length) C.add('error', 'A8', `Kelompok wajib belum ada: ${need.join(', ')}.`, []);

  // Variasi arah angin
  if (st.windVar) {
    C.check('B4');
    const { from, to, tk } = st.windVar;
    const span = (to - from + 360) % 360;
    const w = st.wind;
    if (from % 10 || to % 10 || from > 360 || to > 360) C.add('error', 'B4', 'Variasi arah ditulis kelipatan 10° (010–360).', [tk]);
    if (w && w.ff < 3) {
      C.add('error', 'B4', `Variasi arah hanya ditulis bila kecepatan 3 kt atau lebih (sekarang ${w.ff} kt).${span >= 60 && typeof w.dir === 'number' && w.ff > 0 ? ` Dengan variasi ${span}°, angin ditulis VRB${pad2(w.ff)}KT.` : ''}`, [w.tk, tk], { suggestion: { remove: [tk], ...(span >= 60 && typeof w.dir === 'number' && w.ff > 0 ? { with: { token: w.tk, replace: `VRB${pad2(w.ff)}KT` } } : {}) } });
    } else if (span >= 180) C.add('error', 'B4', `Variasi ${from}V${to} searah jarum jam = ${span}° (180° atau lebih). Periksa urutannya, atau tulis VRB tanpa kelompok ini.`, [tk]);
    else if (span < 60) C.add('error', 'B4', `Variasi arah ${span}° kurang dari 60°; kelompok ini tidak ditulis.`, [tk], { suggestion: { remove: [tk] } });
    else if (w && typeof w.dir === 'number' && (w.dir - from + 360) % 360 > span) C.add('warning', 'B4', `Arah rata-rata ${String(w.dir).padStart(3, '0')}° berada di luar variasi ${tkText(main, tk)}.`, [w.tk, tk]);
    if (w && w.dir === 'VRB' && w.ff >= 3) C.add('error', 'B4', 'VRB tidak ditulis bersama variasi arah.', [w.tk, tk]);
  }

  // Jarak pandang minimum
  const minDir = visdir[0];
  if (minDir) st.visMin = minDir;
  if (minDir && st.vis != null && !minMax) {
    const v = st.vis >= 9999 ? 10000 : st.vis;
    if (minDir.value >= v) C.add('error', 'C2', `Jarak pandang minimum ${id(minDir.value)} m harus lebih kecil dari jarak pandang umum ${fmtVis(st.vis)}.`, [st.visTk, minDir.tk]);
    else if (!(minDir.value < 5000 && (minDir.value < 1500 || minDir.value < v / 2))) C.add('warning', 'C2', 'Jarak pandang minimum hanya dilaporkan bila < 1.500 m, atau < 50% jarak pandang umum dan < 5.000 m.', [minDir.tk]);
    if (visdir[1] && !(minDir.value < 1500 && visdir[1].value > 5000)) C.add('warning', 'C2', 'Jarak pandang maksimum hanya dilaporkan bila minimumnya < 1.500 m dan arah lain > 5.000 m.', [visdir[1].tk]);
  }

  // CAVOK
  if (st.cavok) {
    const extra = [st.visTk, ...visdir.map((x) => x.tk), ...wxTk, ...cloudTk].filter((x) => x != null);
    if (extra.length) C.add('error', 'C3', 'CAVOK menggantikan jarak pandang, cuaca, dan awan; hapus kelompok lainnya.', [seen.cavok.i, ...extra], { suggestion: { remove: extra } });
  } else if (st.vis === 9999 && st.nsc && !st.wx.length && !visdir.length && !auto) {
    C.add('warning', 'C3', 'Jarak pandang ≥10 km, tanpa cuaca dan tanpa awan signifikan: gunakan CAVOK.', [st.visTk, ...cloudTk]);
  }

  // RVR
  if (st.rvr.length > 4) C.add('error', 'D1', 'RVR dilaporkan untuk maksimal 4 runway.', st.rvr.map((r) => r.tk));
  if (st.vis != null) {
    const low = st.vis < 1500 || st.rvr.some((r) => r.value < 1500);
    if (st.rvr.length && !low) C.add('warning', 'D2', 'RVR hanya dilaporkan bila jarak pandang atau RVR kurang dari 1.500 m.', st.rvr.map((r) => r.tk), { suggestion: { remove: st.rvr.map((r) => r.tk) } });
    if (!st.rvr.length && st.vis < 1500 && !auto) C.add('info', 'D2', 'Jarak pandang di bawah 1.500 m: tambahkan RVR bila datanya tersedia.', [st.visTk]);
  }

  // Cuaca
  if (wxTk.length > 3) C.add('error', 'E2', 'Maksimal 3 kelompok cuaca.', wxTk);
  const falls = st.wx.map((code, k) => ({ w: code.match(WX_RE), tk: wxTk[k] })).filter((x) => x.w && !x.w[2]);
  const precipGroups = falls.filter((x) => PRECIP.test(x.w[4] || ''));
  const dryTs = falls.find((x) => x.w[3] === 'TS' && !x.w[4]);
  if (precipGroups.length > 1) C.add('error', 'E2', 'Lebih dari satu jenis presipitasi digabung dalam satu kelompok, yang dominan ditulis dulu (mis. RADZ).', precipGroups.map((x) => x.tk));
  else if (dryTs && precipGroups.length) C.add('error', 'E2', 'Badai guntur dengan hujan digabung dalam satu kelompok (mis. TSRA, -TSRA).', [dryTs.tk, precipGroups[0].tk]);
  if (st.vis != null) {
    C.check('E3');
    const vs = [st.vis, ...visdir.map((x) => x.value)];
    const inRange = (lo, hi) => vs.some((v) => v >= lo && v <= hi);
    st.wx.forEach((code, k) => {
      const at = [wxTk[k], st.visTk];
      if (/^(FZ)?FG$/.test(code) && !inRange(0, 999)) C.add('error', 'E3', `FG (kabut) hanya untuk jarak pandang < 1.000 m; 1.000–5.000 m memakai BR.`, at);
      if (code === 'BR' && !inRange(1000, 5000)) C.add('error', 'E3', `BR (halimun) hanya untuk jarak pandang 1.000–5.000 m (sekarang ${fmtVis(st.vis)}).`, at);
      if (['HZ', 'FU', 'DU', 'SA'].includes(code) && !inRange(0, 5000)) C.add('error', 'E3', `${code} hanya untuk jarak pandang 5.000 m atau kurang (sekarang ${fmtVis(st.vis)}).`, at);
      if (code === 'BR' && st.temp?.t != null && st.temp.td != null && st.temp.t - st.temp.td >= 3) C.add('warning', 'E3', `BR memerlukan kelembapan > 95%, tetapi selisih suhu dan titik embun ${st.temp.t - st.temp.td}°C; pertimbangkan HZ.`, [wxTk[k], st.temp.tk]);
    });
    const cause = falls.some((x) => x.w[4] && x.w[4] !== 'SQ' && x.w[4] !== 'FC');
    if (st.vis <= 5000 && !cause && !st.cavok) C.add('warning', 'E3', `Jarak pandang ${fmtVis(st.vis)} tanpa fenomena penyebab; cantumkan BR, HZ, FU, FG, atau presipitasi.`, [st.visTk, ...wxTk]);
  }

  // Awan
  checkClouds(st, cloudTk, C, { auto });
  const hasTs = st.wx.some((c) => c.includes('TS'));
  const hasCb = st.clouds.some((c) => c.type === 'CB');
  const rmkCb = rmk.some((t) => t.text === 'CB');
  if ((hasTs || rmkCb) && !auto) {
    C.check('F4');
    if (!hasCb) C.add('warning', 'F4', hasTs ? 'Ada badai guntur (TS) tetapi awan CB belum dilaporkan (mis. FEW015CB).' : 'RMK menyebut CB tetapi awan CB belum dilaporkan pada kelompok awan.', hasTs ? wxTk : rmk.filter((t) => t.text === 'CB').map((t) => t.i));
  }

  // RE
  if (st.re.length > 3) C.add('error', 'I1', 'Maksimal 3 kelompok RE.', st.re.map((r) => r.tk));
  st.re.forEach((r) => {
    if (r.code.includes('TS') && falls.some((x) => x.w[3] === 'TS')) C.add('warning', 'I1', `RE${r.code} tidak ditulis bila badai guntur masih berlangsung.`, [r.tk]);
    else if (/RA|DZ|SN/.test(r.code) && precipGroups.some((x) => x.w[1] === '+')) C.add('warning', 'I1', `RE${r.code} tidak ditulis bila presipitasi yang sama masih berlangsung dengan intensitas sama atau lebih kuat.`, [r.tk]);
  });

  // J. TREND
  if (trend.length) result.trend = parseTrend(trend, st, obsMs, C);
  else if (!auto) C.add('warning', 'J1', 'TREND belum ada: tambahkan NOSIG, atau BECMG/TEMPO dari forecaster.', [last.i]);

  return finalize(result, C);
}

const tkText = (list, i) => list.find((t) => t.i === i)?.text || '';

// ── Konteks: METAR/SPECI sebelumnya & laporan pada jam yang sama ────────────────────────────
/** previous: { sandi, observedAt } | null; sameTime: idem (sudah tersimpan untuk jam pengamatan ini). */
function applyMetarContext(result, { previous, sameTime } = {}) {
  const P = result.parsed;
  const ctx = { previous: null, sameTime: null };
  result.context = ctx;
  if (!P || P.nil || !result.state) return refreshSummary(result);
  const now = result.state;
  const add = (level, rule, message, tokens = [], extra = {}) => { result.ran.add(rule); result.issues.push({ level, rule, ref: RULES[rule].ref, message, tokens: tokens.filter((x) => x != null), ...extra }); };

  if (sameTime) {
    const clean = (s) => String(s).toUpperCase().replace(/=\s*$/, '').replace(/\s+/g, ' ').trim();
    const same = clean(sameTime.sandi) === clean(result.normalized);
    const A = clean(sameTime.sandi).split(' '); const B = clean(result.normalized).split(' ');
    ctx.sameTime = { ...sameTime, same, removed: same ? [] : A.filter((t) => !B.includes(t)), added: same ? [] : B.filter((t) => !A.includes(t)) };
    if (!same && !P.cor && !/\bCOR\b/.test(sameTime.sandi)) add('warning', 'A1', `${P.jenis} jam ini sudah ada di Data METAR dengan isi berbeda; koreksi ditulis ${P.jenis} COR.`, [result.tokens.find((t) => t.role === 'ident')?.i], { suggestion: { insertCor: true } });
  }

  if (previous) {
    const prev = validateMetar(previous.sandi, { nowMs: Date.parse(previous.observedAt), refMs: Date.parse(previous.observedAt) });
    const before = prev.state;
    if (before) {
      const reasons = significantChanges(before, now, 'speci');
      ctx.previous = { ...previous, reasons };
      if (P.jenis === 'SPECI') {
        if (reasons.length) add('info', 'S1', `Kriteria SPECI terpenuhi: ${reasons.join('; ')}. Untuk kondisi membaik, SPECI dikirim setelah bertahan 10 menit (SOP 003/2014).`);
        else add('warning', 'S1', 'Tidak ada kriteria SPECI yang terpenuhi dibanding laporan sebelumnya. Abaikan bila memakai kriteria kesepakatan lokal (runway in use, crosswind).');
      }
      const gapMin = P.obsMs != null ? (P.obsMs - Date.parse(previous.observedAt)) / MINUTE : 999;
      if (gapMin > 0 && gapMin <= 65 && !P.auto && !prev.parsed.auto) {
        result.ran.add('T1');
        const stormy = [...now.wx, ...before.wx, ...now.re.map((r) => r.code)].some((c) => /TS|RA/.test(c));
        const dT = now.temp?.t != null && before.temp?.t != null ? now.temp.t - before.temp.t : 0;
        const dQ = now.qnh && before.qnh ? now.qnh.value - before.qnh.value : 0;
        const sg = (n) => `${n > 0 ? '+' : ''}${n}`;
        if (Math.abs(dT) >= (stormy ? 7 : 4)) add('warning', 'T1', `Suhu berubah ${sg(dT)}°C dalam ${gapMin} menit; periksa kembali.`, [now.temp.tk]);
        if (Math.abs(dQ) >= 3) add('warning', 'T1', `QNH berubah ${sg(dQ)} hPa dalam ${gapMin} menit; periksa kembali.`, [now.qnh.tk]);
        // Cuaca pada laporan sebelumnya yang sudah berhenti → RE
        const heavy = (s) => s.wx.filter((c) => !c.startsWith('-') && !c.startsWith('VC') && /(RA|DZ|SN|GR|GS)/.test(c));
        const prevTs = before.wx.some((c) => /^[+-]?TS/.test(c)); const nowTs = now.wx.some((c) => /^[+-]?TS/.test(c));
        const re = now.re.map((r) => r.code).join(' ');
        let missing = '';
        if (!re && heavy(before).length && !heavy(now).length) missing = `RE${heavy(before)[0].replace(/^\+/, '').replace(nowTs ? 'TS' : '', '')}`;
        else if (!re && prevTs && !nowTs) missing = 'RETS';
        if (missing) add('warning', 'I1', `Laporan sebelumnya memuat ${before.wx.join(' ')} dan sekarang sudah berhenti atau melemah; pertimbangkan ${missing}.`, [now.qnh?.tk]);
      }
    }
  }
  return refreshSummary(result);
}

// ── Terjemahan & buletin ────────────────────────────────────────────────────────────────────
function translate(result) {
  const { parsed: P, state: st, tokens } = result;
  if (!P) return '';
  const ad = AERODROME_BY_ICAO[P.icao];
  const lines = [];
  let head = `${P.jenis}${P.cor ? ' koreksi' : ''} ${ad ? `Bandar Udara ${ad.name} (${P.icao})` : P.icao || '-'}`;
  if (P.obsMs != null) {
    const d = new Date(P.obsMs);
    head += `, pengamatan ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} jam ${fmtHm(P.obsMs)} UTC (${fmtHm(P.obsMs + 8 * HOUR)} WITA)`;
  }
  if (P.nil) return `${head}: laporan tidak tersedia (NIL).`;
  lines.push(`${head}${P.auto ? ', pengamatan otomatis' : ''}.`);
  const inMain = (roles) => tokens.filter((t) => t.inMain && roles.includes(t.role)).map((t) => t.text).join(' ');
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const wind = elementsToId(inMain(['wind']));
  if (wind) lines.push(`${cap(wind)}${st.windVar ? `, bervariasi antara ${st.windVar.from}° dan ${st.windVar.to}°` : ''}.`);
  let vis = elementsToId(inMain(['vis', 'cavok']).replace('NDV', ''));
  if (st.visMin) vis += `, terendah ${id(st.visMin.value)} m ke arah ${DIR_ID[st.visMin.dir]}`;
  if (st.rvr.length) vis += `, ${st.rvr.map((r) => `RVR runway ${r.rwy} ${r.sign === 'P' ? 'lebih dari 2.000' : r.sign === 'M' ? `kurang dari ${id(r.value)}` : id(r.value)} m`).join(', ')}`;
  if (vis) lines.push(`${cap(vis)}.`);
  if (st.wx.length) lines.push(`Cuaca: ${st.wx.map((c) => (c.startsWith('VC') ? `${c === 'VCSH' ? 'shower' : wxToId(c.slice(2))} di sekitar bandara` : wxToId(c))).join(', ')}.`);
  const cloud = st.ncd ? 'tidak ada awan yang terdeteksi alat (NCD)' : elementsToId(inMain(['cloud', 'nsc', 'vv']));
  if (cloud) lines.push(`${cap(cloud)}.`);
  const tq = [];
  if (st.temp?.t != null) tq.push(`suhu ${st.temp.t}°C`);
  if (st.temp?.td != null) tq.push(`titik embun ${st.temp.td}°C`);
  if (st.qnh) tq.push(`QNH ${id(st.qnh.value)} hPa`);
  if (tq.length) lines.push(`${cap(tq.join(', '))}.`);
  if (st.re.length) lines.push(`Cuaca yang baru berlalu: ${st.re.map((r) => wxToId(r.code).replace(/ sedang/, '')).join(', ')}.`);
  if (st.ws.length) lines.push(`Wind shear: ${st.ws.map((w) => (w === 'ALL RWY' ? 'semua runway' : `runway ${w.slice(1)}`)).join(', ')}.`);
  result.trend.forEach((g) => {
    if (g.kind === 'NOSIG') { lines.push('Dua jam ke depan: tidak ada perubahan signifikan.'); return; }
    const t = Object.fromEntries((g.times || []).map((x) => [x.code, `${x.hhmm.slice(0, 2)}.${x.hhmm.slice(2)}`]));
    const when = t.AT ? `pada ${t.AT} UTC` : [t.FM && `mulai ${t.FM}`, t.TL && `sampai ${t.TL}`].filter(Boolean).join(' ') + (t.FM || t.TL ? ' UTC' : 'dalam 2 jam ke depan');
    lines.push(`${g.kind === 'TEMPO' ? 'Sementara' : 'Berangsur menjadi'} (${when}): ${elementsToId(g.text) || '-'}.`);
  });
  const r = tokens.findIndex((x) => x.text === 'RMK' && x.role === 'header' && x.inBody);
  if (r >= 0) lines.push(`Catatan: ${tokens.slice(r + 1).filter((x) => x.inBody).map((x) => x.text).join(' ')}.`);
  return lines.join('\n');
}

function finalize(result, C) {
  result.ran = C.ran;
  const P = result.parsed;
  const from = result.tokens.findIndex((t) => t.role === 'ident');
  if (from >= 0) {
    let end = result.tokens.findIndex((t, k) => k >= from && t.hasEq);
    if (end < 0) end = result.tokens.length - 1;
    const used = result.tokens.slice(from, end + 1);
    let trend = false;
    used.forEach((t) => { t.inBody = true; if (t.role === 'change') trend = true; t.inMain = !trend; });
    result.normalized = `${used.map((t) => t.asText || t.text).join(' ')}=`;
    result.translation = translate(result);
    // WATT = 33 (butir 5 no. 24), bandara NTT lain = 40 (sesuai buletin yang beredar di GTS); waktu = jam pengamatan.
    // SPECI memakai kode data WMO "SP"; belum ada contohnya di data GTS stasiun.
    if (AERODROME_BY_ICAO[P?.icao] && P.obsMs != null) {
      const d = new Date(P.obsMs);
      const ttaaii = `${P.jenis === 'SPECI' ? 'SPID' : 'SAID'}${P.icao === 'WATT' ? '33' : '40'}`;
      const time = `${pad2(d.getUTCDate())}${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}`;
      const bbb = P.cor ? 'CCA' : '';
      const heading = `${ttaaii} ${P.icao} ${time}${bbb ? ` ${bbb}` : ''}`;
      result.bulletin = { heading, ttaaii, time, bbb, text: `${heading}\n${result.normalized}` };
    }
  }
  return refreshSummary(result);
}

/** Saran perbaikan → potongan teks [{start,end,text}] pada sandi asli, agar client cukup menerapkannya. */
function toEdits(sg, tokens, ident) {
  const span = (i) => ({ start: tokens[i].start, end: tokens[i].end });
  const cut = (i) => ({ start: i > 0 ? tokens[i - 1].end : tokens[i].start, end: tokens[i].end, text: '' });
  if (sg.replace != null) return [{ ...span(sg.token), text: sg.replace }];
  if (sg.swap) return [{ ...span(sg.swap[0]), text: tokens[sg.swap[1]].text }, { ...span(sg.swap[1]), text: tokens[sg.swap[0]].text }];
  if (sg.remove) return [...sg.remove.map(cut), ...(sg.with ? [{ ...span(sg.with.token), text: sg.with.replace }] : [])];
  const after = ident && { start: ident.end, end: ident.end, text: ' COR' };
  if (sg.moveCor != null && after) return [after, cut(sg.moveCor)];
  if (sg.insertCor && after) return [after];
  return null;
}

function refreshSummary(result) {
  const ident = result.tokens.find((t) => t.role === 'ident');
  result.issues.forEach((iss) => {
    if (iss.suggestion && !iss.suggestion.appendEq && !iss.suggestion.edits) {
      const edits = toEdits(iss.suggestion, result.tokens, ident);
      if (edits) iss.suggestion = { edits }; else delete iss.suggestion;
    }
  });
  const rank = { error: 3, warning: 2, info: 1 };
  result.tokens.forEach((t) => { t.level = null; });
  result.issues.forEach((iss) => iss.tokens.forEach((ti) => {
    const t = result.tokens[ti];
    if (t && rank[iss.level] > (rank[t.level] || 0)) t.level = iss.level;
  }));
  const flagged = new Set(result.issues.filter((i) => i.level !== 'info').map((i) => i.rule));
  result.passed = [...result.ran].filter((r) => !flagged.has(r)).sort().map((r) => ({ rule: r, ...RULES[r] }));
  const count = (l) => result.issues.filter((i) => i.level === l).length;
  result.summary = { error: count('error'), warning: count('warning'), info: count('info'), passed: result.passed.length };
  result.issues.sort((a, b) => rank[b.level] - rank[a.level]);
  return result;
}

module.exports = { RULES, validateMetar, applyMetarContext, significantChanges, classify };
