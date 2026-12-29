/**
 * TAF Validator — validasi sandi TAF sebelum dikirim ke GTS/BMKGsatu.
 * Acuan: SOP Penyediaan, Penyebaran, dan Verifikasi Aerodrome Forecast (TAF) BMKG 2025
 * (butir 11–15, Template TAF, Tabel Sandi 4678, Lampiran 22).
 *
 * Fungsi murni (tanpa DB). Konteks METAR/TAF sebelumnya dihitung di routes/tafValidator.js
 * memakai compareStates() dari modul ini.
 *
 * Tingkat temuan: 'error' (melanggar format/aturan wajib), 'warning' (anjuran SOP / perlu dicek),
 * 'info' (keterangan).
 */

// ── Lampiran 22: bandara tanggung jawab Stasiun Meteorologi El Tari ──────────────────────────
// metar = sumber METAR pembanding: 'database' (Data METAR), 'langsung' (diambil dari n8n, tidak disimpan),
// 'tidak_ada' (bandara tanpa METAR). Tanpa nilai: belum tersedia.
const TAF_AERODROMES = [
  { icao: 'WATT', name: 'El Tari', heading: 'FTID33', validityHours: 24, metar: 'database' },
  { icao: 'WATA', name: 'A. A. Bere Tallo', heading: 'FTID40', validityHours: 24, metar: 'langsung' },
  { icao: 'WATW', name: 'Wonopito', heading: 'FTID40', validityHours: 24, metar: 'tidak_ada' },
  { icao: 'WATC', name: 'Fransiskus Xaverius Seda', heading: 'FTID40', validityHours: 24 },
  { icao: 'WATE', name: 'H. Hasan Aroeboesman', heading: 'FTID40', validityHours: 24 },
  { icao: 'WATG', name: 'Frans Sales Lega', heading: 'FTID40', validityHours: 24 },
  { icao: 'WATB', name: 'Soa', heading: 'FTID40', validityHours: 24 },
  { icao: 'WATL', name: 'Gewayantana', heading: 'FTID40', validityHours: 24 },
  { icao: 'WATM', name: 'Mali', heading: 'FTID40', validityHours: 24 },
  { icao: 'WATO', name: 'Komodo', heading: 'FTID40', validityHours: 24 },
  { icao: 'WATR', name: 'David Constantijn Saudale', heading: 'FTID40', validityHours: 24 },
  { icao: 'WATS', name: 'Tardamu', heading: 'FTID40', validityHours: 24 },
  { icao: 'WATU', name: 'Umbu Mehang Kunda', heading: 'FTID40', validityHours: 24 },
  { icao: 'WATK', name: 'Lede Kalumbang', heading: 'FTID40', validityHours: 24 },
];
const AERODROME_BY_ICAO = Object.fromEntries(TAF_AERODROMES.map((a) => [a.icao, a]));

// ── Daftar aturan (untuk daftar "lolos") ────────────────────────────────────────────────────
const RULES = {
  A1: { label: 'Kelompok identifikasi (TAF/AMD/COR, ICAO, waktu terbit)', ref: '12.a' },
  A2: { label: 'Indikator lokasi termasuk bandara tanggung jawab El Tari', ref: 'Lampiran 22' },
  A3: { label: 'Penulisan NIL / CNL', ref: '12.a; Contoh TAF 3–4' },
  A4: { label: 'Diakhiri tanda "="', ref: '15.c.3' },
  A5: { label: 'Semua kelompok sandi dikenali', ref: '12' },
  B1: { label: 'Periode validitas', ref: '11.b, 11.e, Tabel I, Lampiran 22' },
  B2: { label: 'Periode AMD/COR = sisa periode TAF', ref: '11.k, 11.n' },
  C1: { label: 'Format angin permukaan', ref: '12.b' },
  C2: { label: 'Penggunaan VRB', ref: '12.b.2' },
  C3: { label: 'Gust ≥ kecepatan rata-rata + 10 kt', ref: '12.b.3' },
  D1: { label: 'Pembulatan visibilitas', ref: '12.c.2' },
  D2: { label: 'Urutan unsur (angin → visibilitas → cuaca → awan)', ref: 'Template TAF; Contoh TAF 5' },
  E1: { label: 'Sandi cuaca sesuai Tabel 4678', ref: '12.d, Tabel Sandi 4678' },
  E2: { label: 'Maksimal 3 kelompok cuaca', ref: '12.d.2' },
  E3: { label: 'NSW hanya pada kelompok perubahan', ref: '12.d.3' },
  E4: { label: 'Konsistensi cuaca dengan visibilitas', ref: 'Lampiran 21' },
  F1: { label: 'Format awan / visibilitas vertikal / NSC', ref: '12.e' },
  F2: { label: 'Jumlah & urutan lapisan awan', ref: '12.e.2.b–c' },
  F3: { label: 'Kriteria lapisan II (≥SCT) dan III (≥BKN)', ref: '12.e.2.c' },
  F4: { label: 'Badai guntur disertai awan CB', ref: '12.e.4.b' },
  G1: { label: 'Penggunaan CAVOK', ref: '12.f' },
  H1: { label: 'Kelompok suhu TX/TN', ref: '12.g' },
  I1: { label: 'Format kelompok perubahan', ref: '12.h' },
  I2: { label: 'Periode perubahan di dalam validitas TAF', ref: '12.h.1; Contoh TAF 5' },
  I3: { label: 'Durasi BECMG 1–4 jam', ref: '12.h.4' },
  I4: { label: 'PROB hanya 30/40, tidak dengan BECMG/FM', ref: '12.h.7' },
  I5: { label: 'Maksimal 5 kelompok perubahan', ref: '11.l' },
  I6: { label: 'Tidak ada periode tumpang tindih', ref: '12.h.3' },
  I7: { label: 'Kelompok perubahan berisi unsur cuaca', ref: '12.h.4' },
  J1: { label: 'Perubahan memenuhi kriteria signifikan', ref: '12.i' },
  K1: { label: 'Jendela pengiriman TAF', ref: '15.c.4' },
  K2: { label: 'Waktu terbit 1 jam sebelum validitas', ref: '11.d' },
  L1: { label: 'Kondisi awal sesuai METAR terakhir', ref: '11.d' },
  M1: { label: 'Periode AMD/COR sesuai TAF yang digantikan', ref: '11.k, 11.m, 11.n' },
};

const CHANGE_LABEL = { BECMG: 'BECMG', TEMPO: 'TEMPO', FM: 'FM' };
const VIS_THRESHOLDS = [150, 350, 600, 800, 1500, 3000, 5000];
const CLOUD_THRESHOLDS = [100, 200, 500, 1000, 1500];
const AMOUNT_OKTA = { FEW: '1–2 okta', SCT: '3–4 okta', BKN: '5–7 okta', OVC: '8 okta' };
const AMOUNT_RANK = { FEW: 1, SCT: 2, BKN: 3, OVC: 4 };

const WX_RE = /^([+-])?(VC)?(MI|BC|PR|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|PL|GR|GS)+|FG|BR|SA|DU|HZ|FU|VA|PO|SQ|FC|DS|SS)?$/;
const PRECIP_RE = /(DZ|RA|SN|SG|PL|GR|GS)/;

// ── Util waktu ──────────────────────────────────────────────────────────────────────────────
const HOUR = 3600000;
const pad2 = (n) => String(n).padStart(2, '0');

/** Hari-jam-menit → epoch ms, memilih bulan (sebelum/sekarang/sesudah) yang paling dekat ke refMs. */
function resolveDdhh(day, hour, min, refMs) {
  const ref = new Date(refMs);
  let best = null;
  for (const off of [-1, 0, 1]) {
    const y = ref.getUTCFullYear();
    const m = ref.getUTCMonth() + off;
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    if (day < 1 || day > dim) continue;
    const t = Date.UTC(y, m, day, hour, min);
    if (best === null || Math.abs(t - refMs) < Math.abs(best - refMs)) best = t;
  }
  return best;
}

const fmtDdhh = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCDate())}${pad2(d.getUTCHours())}`; };
const fmtHm = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCHours())}.${pad2(d.getUTCMinutes())}`; };
const fmtYmd = (ms) => new Date(ms).toISOString().slice(0, 10);
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const fmtTglJam = (ms) => { const d = new Date(ms); return `tanggal ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} jam ${fmtHm(ms)} UTC`; };

// ── Tokenisasi (posisi pada teks asli untuk sorotan di editor) ──────────────────────────────
function tokenize(raw) {
  // Tanda kutip (salinan CSV/DB) diganti spasi agar posisi karakter tetap sama.
  const text = String(raw || '').replace(/["“”]/g, ' ');
  const out = [];
  const re = /\S+/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    let t = m[0];
    let end = m.index + t.length;
    let hasEq = false;
    while (t.endsWith('=')) { t = t.slice(0, -1); end -= 1; hasEq = true; }
    const token = { i: out.length, raw: m[0], text: t.toUpperCase(), start: m.index, end, hasEq };
    if (t.length > 0) out.push(token);
    else if (out.length) out[out.length - 1].hasEq = true; // "=" berdiri sendiri
  }
  return out;
}

// ── Klasifikasi token unsur cuaca ───────────────────────────────────────────────────────────
function classify(t) {
  let m = t.match(/^(VRB|\d{3})(P?\d{2,3})(?:G(P?\d{2,3}))?KT$/);
  if (m) return { kind: 'wind', rank: 1, dir: m[1] === 'VRB' ? 'VRB' : parseInt(m[1], 10), ffRaw: m[2], gRaw: m[3] || null };
  if (/^(VRB|\d{3})\d{2,3}(G\d{2,3})?(MPS|KMH)$/.test(t)) return { kind: 'wind', rank: 1, badUnit: true };
  if (t === 'CAVOK') return { kind: 'cavok', rank: 2 };
  if (/^\d{4}$/.test(t)) return { kind: 'vis', rank: 2, value: parseInt(t, 10) };
  if (t === 'NSW') return { kind: 'nsw', rank: 3 };
  if (t === 'NSC') return { kind: 'nsc', rank: 4 };
  m = t.match(/^(FEW|SCT|BKN|OVC)(\d{3})(CB|TCU)?$/);
  if (m) return { kind: 'cloud', rank: 4, amt: m[1], h: parseInt(m[2], 10) * 100, type: m[3] || null };
  m = t.match(/^VV(\d{3}|\/\/\/)$/);
  if (m) return { kind: 'vv', rank: 4, h: m[1] === '///' ? null : parseInt(m[1], 10) * 100 };
  if (['SKC', 'NCD', 'CLR'].includes(t)) return { kind: 'badcloud', rank: 4 };
  m = t.match(/^(TX|TN)(M?)(\d{2})\/(\d{2})(\d{2})Z$/);
  if (m) return { kind: 'temp', rank: 5, which: m[1], value: (m[2] ? -1 : 1) * parseInt(m[3], 10), day: parseInt(m[4], 10), hour: parseInt(m[5], 10) };
  if (/^(TX|TN)/.test(t)) return { kind: 'badtemp', rank: 5 };
  if (/^[+-]?[A-Z]{2,9}$/.test(t)) {
    const w = t.match(WX_RE);
    if (w && (w[3] || w[4])) return { kind: 'wx', rank: 3, code: t, intensity: w[1] || '', vc: !!w[2], desc: w[3] || '', phen: w[4] || '' };
  }
  return { kind: 'unknown' };
}

// ── Pengumpul temuan ────────────────────────────────────────────────────────────────────────
function makeCollector() {
  const issues = [];
  const ran = new Set();
  return {
    issues,
    ran,
    check(rule) { ran.add(rule); },
    add(level, rule, message, tokens = [], extra = {}) {
      ran.add(rule);
      issues.push({ level, rule, ref: RULES[rule]?.ref || '', message, tokens: tokens.filter((x) => x != null), ...extra });
    },
  };
}

// ── State & perbandingan (kriteria signifikan 12.i) ─────────────────────────────────────────
function emptyState() {
  return { wind: null, vis: null, cavok: false, wx: [], clouds: [], vv: null, nsc: false, hasCloudInfo: false };
}

function stateFromElements(el, base) {
  const s = base ? JSON.parse(JSON.stringify(base)) : emptyState();
  if (el.wind) s.wind = el.wind;
  if (el.cavok) {
    s.cavok = true; s.vis = 10000; s.wx = []; s.clouds = []; s.vv = null; s.nsc = false; s.hasCloudInfo = true;
  }
  if (el.vis != null) { s.vis = el.vis === 9999 ? 10000 : el.vis; s.cavok = false; }
  if (el.nsw) s.wx = [];
  if (el.wx.length) { s.wx = el.wx.map((w) => w.code); s.cavok = false; }
  if (el.clouds.length || el.nsc || el.vv) {
    s.clouds = el.clouds.map((c) => ({ amt: c.amt, h: c.h, type: c.type }));
    s.nsc = !!el.nsc;
    s.vv = el.vv ? (el.vv.h ?? 0) : null;
    s.hasCloudInfo = true;
    s.cavok = false;
  }
  return s;
}

function wxKeys(codes) {
  const keys = new Set();
  (codes || []).forEach((c) => {
    if (c.includes('TS')) keys.add('TS');
    if (c.includes('FZ')) keys.add(c.includes('FG') ? 'FZFG' : 'FZ-PRESIPITASI');
    if (PRECIP_RE.test(c) && !c.startsWith('-') && !c.startsWith('VC')) keys.add(c.startsWith('+') ? 'PRESIPITASI LEBAT' : 'PRESIPITASI SEDANG');
    ['DRDU', 'DRSA', 'BLDU', 'BLSA', 'SQ', 'FC'].forEach((k) => { if (c.includes(k)) keys.add(k); });
    if (/FG$/.test(c) && !/^(MI|BC|PR)/.test(c.replace(/^[+-]/, ''))) keys.add('FG');
  });
  return keys;
}

const ceilingOf = (s) => {
  if (s.vv != null) return s.vv;
  const bo = s.clouds.filter((c) => c.amt === 'BKN' || c.amt === 'OVC').map((c) => c.h);
  return bo.length ? Math.min(...bo) : Infinity;
};
const lowestOf = (s) => (s.clouds.length ? Math.min(...s.clouds.map((c) => c.h)) : Infinity);
const crosses = (a, b, thresholds) => thresholds.find((t) => (a < t && b >= t) || (a >= t && b < t));
const visOf = (s) => (s.cavok ? 10000 : s.vis);
const fmtVis = (v) => (v == null ? '-' : v >= 10000 ? '≥10 km' : `${v} m`);
const fmtFt = (h) => (h === Infinity || h == null ? 'tanpa batas' : `${h.toLocaleString('id-ID')} ft`);

/** Alasan perubahan signifikan dari state a → b (kriteria 12.i). [] = tidak signifikan. */
function compareStates(a, b, { only } = {}) {
  const reasons = [];
  const use = (k) => !only || only.includes(k);
  if (use('wind') && a.wind && b.wind) {
    const ffA = a.wind.ff; const ffB = b.wind.ff;
    if (typeof a.wind.dir === 'number' && typeof b.wind.dir === 'number' && Math.max(ffA, ffB) >= 10) {
      let d = Math.abs(a.wind.dir - b.wind.dir); if (d > 180) d = 360 - d;
      if (d >= 60) reasons.push(`arah angin berubah ${d}° (≥60°, kecepatan ≥10 kt)`);
    }
    if (Math.abs(ffA - ffB) >= 10) reasons.push(`kecepatan angin berubah ${Math.abs(ffA - ffB)} kt (≥10 kt)`);
    const gA = a.wind.gust || ffA; const gB = b.wind.gust || ffB;
    if ((a.wind.gust || b.wind.gust) && Math.abs(gA - gB) >= 10 && Math.max(ffA, ffB) >= 15) reasons.push('gust berubah ≥10 kt (kecepatan ≥15 kt)');
  }
  if (use('vis')) {
    const vA = visOf(a); const vB = visOf(b);
    if (vA != null && vB != null) {
      const t = crosses(vA, vB, VIS_THRESHOLDS);
      if (t) reasons.push(`visibilitas ${fmtVis(vA)} → ${fmtVis(vB)} melewati batas ${t} m`);
    }
  }
  if (use('wx')) {
    const kA = wxKeys(a.wx); const kB = wxKeys(b.wx);
    const started = [...kB].filter((k) => !kA.has(k));
    const ended = [...kA].filter((k) => !kB.has(k));
    if (started.length) reasons.push(`mulai: ${started.join(', ')}`);
    if (ended.length) reasons.push(`berakhir: ${ended.join(', ')}`);
  }
  if (use('cloud') && a.hasCloudInfo && b.hasCloudInfo) {
    const cA = ceilingOf(a); const cB = ceilingOf(b);
    const lA = lowestOf(a); const lB = lowestOf(b);
    const tc = crosses(cA, cB, CLOUD_THRESHOLDS);
    if (tc) reasons.push(`ceiling BKN/OVC ${fmtFt(cA)} → ${fmtFt(cB)} melewati ${tc} ft`);
    else {
      const tl = crosses(lA, lB, CLOUD_THRESHOLDS);
      if (tl) reasons.push(`dasar awan terendah ${fmtFt(lA)} → ${fmtFt(lB)} melewati ${tl} ft`);
    }
    const boA = cA < 1500; const boB = cB < 1500;
    if (boA !== boB && !tc) reasons.push(boB ? 'awan di bawah 1.500 ft menjadi BKN/OVC' : 'BKN/OVC di bawah 1.500 ft menjadi NSC/FEW/SCT');
    const cbA = a.clouds.some((c) => c.type); const cbB = b.clouds.some((c) => c.type);
    if (cbA !== cbB) reasons.push(cbB ? 'awan CB/TCU muncul' : 'awan CB/TCU hilang');
  }
  return reasons;
}

// ── Parser unsur satu kelompok (grup awal / perubahan) ──────────────────────────────────────
function parseElements(tokens, ctx, C) {
  const el = { wind: null, vis: null, cavok: false, wx: [], nsw: false, clouds: [], nsc: false, vv: null, temps: [], tokens: [] };
  let maxRank = 0;
  let maxRankTok = null;
  const where = ctx.label;

  tokens.forEach((tk) => {
    const c = classify(tk.text);
    tk.role = c.kind;
    el.tokens.push(tk.i);
    if (c.kind === 'unknown') {
      C.add('error', 'A5', `"${tk.text}" bukan kelompok sandi TAF yang dikenal (${where}).`, [tk.i]);
      return;
    }
    if (c.rank) {
      if (c.rank < maxRank) {
        C.add('error', 'D2', `Urutan unsur salah di ${where}: "${tk.text}" harus ditulis sebelum "${maxRankTok.text}" (angin → visibilitas → cuaca → awan).`, [tk.i, maxRankTok.i]);
      } else { maxRank = c.rank; maxRankTok = tk; }
    }

    switch (c.kind) {
      case 'wind': {
        C.check('C1'); C.check('C3');
        if (el.wind) { C.add('error', 'C1', `Kelompok angin ganda di ${where}.`, [tk.i]); return; }
        if (c.badUnit) { C.add('error', 'C1', `Satuan angin harus KT (knot): "${tk.text}".`, [tk.i]); return; }
        const parseSpd = (s) => (s && s.startsWith('P') ? { v: parseInt(s.slice(1), 10), p: true } : { v: parseInt(s, 10), p: false });
        const ff = parseSpd(c.ffRaw); const g = c.gRaw ? parseSpd(c.gRaw) : null;
        el.wind = { dir: c.dir, ff: ff.v, gust: g ? g.v : null, token: tk.i };
        if (typeof c.dir === 'number') {
          if (c.dir > 360 || c.dir % 10 !== 0) C.add('error', 'C1', `Arah angin ${pad2(c.dir).padStart(3, '0')} harus kelipatan 10° antara 000–360.`, [tk.i]);
          if (c.dir === 0 && ff.v > 0) C.add('error', 'C1', 'Arah 000 hanya untuk angin tenang (00000KT).', [tk.i]);
          if (c.dir !== 0 && ff.v === 0) C.add('error', 'C1', 'Angin tenang ditulis 00000KT.', [tk.i]);
        } else if (ff.v >= 3) {
          C.add('warning', 'C2', `VRB dengan kecepatan ${ff.v} kt: pastikan variasi arah ≥180° atau arah tidak dapat diprakirakan (mis. TS).`, [tk.i]);
        } else C.check('C2');
        [ff, g].forEach((s, idx) => {
          if (!s) return;
          if (!s.p && s.v >= 100) C.add('error', 'C1', `Kecepatan ${s.v} kt ≥100 kt ditulis P99 (mis. P99KT).`, [tk.i]);
          if (s.p && s.v !== 99) C.add('error', 'C1', 'Indikator P hanya untuk P99.', [tk.i]);
          if (!s.p && String(idx === 0 ? c.ffRaw : c.gRaw).length === 3) C.add('error', 'C1', 'Kecepatan angin ditulis 2 digit (gunakan P99 untuk ≥100 kt).', [tk.i]);
        });
        if (g && g.v - ff.v < 10) C.add('error', 'C3', `Gust ${g.v} kt kurang dari kecepatan rata-rata + 10 kt (${ff.v + 10} kt); hapus G${pad2(g.v)} bila selisih < 10 kt.`, [tk.i]);
        break;
      }
      case 'cavok':
        C.check('G1');
        el.cavok = true; el.cavokTok = tk.i;
        break;
      case 'vis': {
        C.check('D1');
        if (el.vis != null) { C.add('error', 'D1', `Visibilitas ganda di ${where}.`, [tk.i]); return; }
        el.vis = c.value; el.visTok = tk.i;
        const v = c.value;
        let step = 0;
        if (v === 9999) step = 0;
        else if (v <= 800) step = 50;
        else if (v < 5000) step = 100;
        else step = 1000;
        if (step && v % step !== 0) {
          const s = Math.floor(v / step) * step;
          C.add('error', 'D1', `Visibilitas ${tk.text} harus dibulatkan ke bawah kelipatan ${step} m → ${String(s).padStart(4, '0')}.`, [tk.i], { suggestion: { token: tk.i, replace: String(s).padStart(4, '0') } });
        }
        if (v >= 10000) C.add('error', 'D1', 'Visibilitas ≥10 km ditulis 9999.', [tk.i]);
        break;
      }
      case 'nsw':
        el.nsw = true; el.nswTok = tk.i;
        break;
      case 'wx': {
        C.check('E1'); C.check('E2');
        el.wx.push({ code: c.code, token: tk.i });
        const core = c.phen;
        if (c.vc) C.add('warning', 'E1', `"${tk.text}": kualifikasi VC tidak tercantum pada Template TAF.`, [tk.i]);
        if (c.intensity && !PRECIP_RE.test(core)) C.add('error', 'E1', `Intensitas ${c.intensity} hanya untuk presipitasi (mis. ${c.intensity}RA, ${c.intensity}TSRA): "${tk.text}".`, [tk.i]);
        if (['MI', 'BC', 'PR'].includes(c.desc) && core !== 'FG') C.add('error', 'E1', `Deskriptor ${c.desc} hanya untuk FG: "${tk.text}".`, [tk.i]);
        if (['DR', 'BL'].includes(c.desc) && !['DU', 'SA', 'SN'].includes(core)) C.add('error', 'E1', `Deskriptor ${c.desc} hanya untuk DU/SA: "${tk.text}".`, [tk.i]);
        if (c.desc === 'FZ' && !['FG', 'DZ', 'RA'].includes(core)) C.add('error', 'E1', `FZ hanya untuk FG, DZ, atau RA: "${tk.text}".`, [tk.i]);
        if (c.desc === 'SH' && !PRECIP_RE.test(core)) C.add('error', 'E1', `SH harus diikuti presipitasi (mis. SHRA): "${tk.text}".`, [tk.i]);
        if (!c.desc && !core) C.add('error', 'E1', `"${tk.text}" bukan sandi cuaca.`, [tk.i]);
        break;
      }
      case 'cloud':
        C.check('F1'); C.check('F2');
        el.clouds.push({ amt: c.amt, h: c.h, type: c.type, token: tk.i });
        break;
      case 'nsc':
        C.check('F1');
        el.nsc = true; el.nscTok = tk.i;
        break;
      case 'vv':
        C.check('F1');
        el.vv = { h: c.h, token: tk.i };
        break;
      case 'badcloud':
        C.add('error', 'F1', `"${tk.text}" tidak dipakai di TAF; gunakan NSC atau CAVOK.`, [tk.i]);
        break;
      case 'temp':
        C.check('H1');
        el.temps.push({ ...c, token: tk.i });
        break;
      case 'badtemp':
        C.add('error', 'H1', `Format suhu "${tk.text}" salah; contoh TX32/1606Z TN24/1622Z.`, [tk.i]);
        break;
      default:
    }
  });

  // Cuaca
  if (el.wx.length > 3) C.add('error', 'E2', `Maksimal 3 kelompok cuaca (${where} berisi ${el.wx.length}).`, el.wx.slice(3).map((w) => w.token));
  if (el.nsw && el.wx.length) C.add('error', 'E1', `NSW tidak boleh bersama kelompok cuaca lain (${where}).`, [el.nswTok]);
  // Awan
  if (el.nsc && (el.clouds.length || el.vv)) C.add('error', 'F1', `NSC tidak boleh bersama kelompok awan lain (${where}).`, [el.nscTok]);
  if (el.vv && el.clouds.length) C.add('error', 'F1', `Visibilitas vertikal (VV) menggantikan kelompok awan; jangan digabung (${where}).`, [el.vv.token]);
  if (el.clouds.length) {
    const conv = el.clouds.filter((c) => c.type);
    const plain = el.clouds.filter((c) => !c.type);
    if (el.clouds.length > 4 || plain.length > 3) C.add('error', 'F2', `Terlalu banyak lapisan awan di ${where}: maksimal 3 lapisan + lapisan CB/TCU.`, el.clouds.map((c) => c.token));
    for (let k = 1; k < el.clouds.length; k += 1) {
      if (el.clouds[k].h < el.clouds[k - 1].h) {
        C.add('error', 'F2', `Lapisan awan harus urut dari rendah ke tinggi (${where}).`, [el.clouds[k].token]);
        break;
      }
    }
    C.check('F3');
    plain.forEach((c, n) => {
      if (n === 1 && c.amt === 'FEW') C.add('warning', 'F3', `Lapisan II harus lebih dari 2 okta (SCT/BKN/OVC), bukan FEW (${where}).`, [c.token]);
      if (n === 2 && AMOUNT_RANK[c.amt] < 3) C.add('warning', 'F3', `Lapisan III harus lebih dari 4 okta (BKN/OVC) (${where}).`, [c.token]);
    });
    plain.filter((c) => c.h > 5000).forEach((c) => C.add('info', 'F1', `Awan ${c.amt} ${fmtFt(c.h)} di atas 5.000 ft biasanya tidak dicantumkan (kecuali CB/TCU) — 12.e.4.`, [c.token]));
    if (conv.length > 1 && new Set(conv.map((c) => c.h)).size < conv.length) C.add('warning', 'F2', 'CB dan TCU pada tinggi sama dilaporkan sebagai satu lapisan CB (12.e.2.e).', conv.map((c) => c.token));
  }
  // CAVOK
  if (el.cavok) {
    const extra = [el.visTok, ...el.wx.map((w) => w.token), ...el.clouds.map((c) => c.token), el.nscTok, el.vv?.token, el.nswTok].filter((x) => x != null);
    if (extra.length) C.add('error', 'G1', `CAVOK menggantikan visibilitas, cuaca, dan awan — hapus kelompok lain di ${where}.`, [el.cavokTok, ...extra]);
  }
  return el;
}

// ── Validasi utama ──────────────────────────────────────────────────────────────────────────
/**
 * @param {string} raw     Sandi TAF (boleh diawali baris heading GTS).
 * @param {object} opts    { nowMs, refMs (acuan bulan untuk DDHHmm; default nowMs — dipakai untuk cek TAF terdahulu), icao (pilihan form), jenis ('TAF'|'AMD'|'COR') }
 */
function validateTaf(raw, opts = {}) {
  const nowMs = Number.isFinite(opts.nowMs) ? opts.nowMs : Date.now();
  const C = makeCollector();
  const tokens = tokenize(raw);
  const result = {
    tokens,
    issues: C.issues,
    passed: [],
    parsed: null,
    groups: [],
    normalized: '',
    translation: '',
    bulletin: null,
    summary: { error: 0, warning: 0, info: 0, passed: 0 },
  };
  if (!tokens.length) return finalize(result, C);

  let p = 0;
  // Heading GTS di depan (FTID33 WATT 151700 [BBB]) dibuang.
  let header = null;
  if (/^[FL]T[A-Z]{2}\d{2}$/.test(tokens[0].text)) {
    header = { ttaaii: tokens[0].text, tokens: [0] };
    tokens[0].role = 'header';
    p = 1;
    if (tokens[p] && /^[A-Z]{4}$/.test(tokens[p].text)) { header.cccc = tokens[p].text; tokens[p].role = 'header'; header.tokens.push(p); p += 1; }
    if (tokens[p] && /^\d{6}$/.test(tokens[p].text)) { header.time = tokens[p].text; tokens[p].role = 'header'; header.tokens.push(p); p += 1; }
    if (tokens[p] && /^(AA|CC|RR)[A-X]$/.test(tokens[p].text)) { header.bbb = tokens[p].text; tokens[p].role = 'header'; header.tokens.push(p); p += 1; }
  }
  const body = tokens.slice(p);
  const tk = (k) => body[k];

  // ── A. Identifikasi
  C.check('A1'); C.check('A2'); C.check('A4'); C.check('A5');
  let k = 0;
  let jenis = 'TAF';
  if (!tk(k) || tk(k).text !== 'TAF') {
    C.add('error', 'A1', 'Sandi harus diawali kata TAF.', tk(k) ? [tk(k).i] : []);
    if (tk(k) && tk(k).text === 'METAR') return finalize(result, C);
  } else { tk(k).role = 'ident'; k += 1; }
  if (tk(k) && (tk(k).text === 'AMD' || tk(k).text === 'COR')) { jenis = tk(k).text; tk(k).role = 'ident'; k += 1; }

  let icao = null;
  if (tk(k) && /^[A-Z]{4}$/.test(tk(k).text) && !['NIL', 'CNL'].includes(tk(k).text)) {
    icao = tk(k).text; tk(k).role = 'ident';
    if (!AERODROME_BY_ICAO[icao]) C.add('error', 'A2', `${icao} bukan bandara tanggung jawab Stamet El Tari (Lampiran 22).`, [tk(k).i]);
    else if (opts.icao && opts.icao !== icao) C.add('warning', 'A2', `Sandi untuk ${icao}, sedangkan bandara terpilih ${opts.icao}.`, [tk(k).i]);
    k += 1;
  } else C.add('error', 'A1', 'Indikator lokasi ICAO (4 huruf, mis. WATT) tidak ditemukan setelah TAF.', tk(k) ? [tk(k).i] : []);

  let issueMs = null;
  let issueTok = null;
  if (tk(k) && /^\d{6}Z$/.test(tk(k).text)) {
    issueTok = tk(k);
    const d = parseInt(issueTok.text.slice(0, 2), 10); const h = parseInt(issueTok.text.slice(2, 4), 10); const mi = parseInt(issueTok.text.slice(4, 6), 10);
    if (h > 23 || mi > 59 || d < 1 || d > 31) C.add('error', 'A1', `Waktu terbit ${issueTok.text} tidak valid.`, [issueTok.i]);
    else issueMs = resolveDdhh(d, h, mi, Number.isFinite(opts.refMs) ? opts.refMs : nowMs);
    issueTok.role = 'time';
    k += 1;
  } else C.add('error', 'A1', 'Waktu terbit YYGGggZ (mis. 151700Z) tidak ditemukan.', tk(k) ? [tk(k).i] : []);

  if (opts.jenis && opts.jenis !== jenis) C.add('warning', 'A1', `Jenis terpilih ${opts.jenis === 'TAF' ? 'TAF biasa' : `TAF ${opts.jenis}`}, tetapi sandi ditulis ${jenis === 'TAF' ? 'tanpa AMD/COR' : `TAF ${jenis}`}.`, issueTok ? [body[0]?.i] : []);

  const last = tokens[tokens.length - 1];
  if (!last.hasEq) C.add('error', 'A4', 'Sandi TAF harus diakhiri tanda sama dengan (=).', [last.i], { suggestion: { appendEq: true } });
  const eqInside = tokens.slice(0, -1).find((t) => t.hasEq);
  if (eqInside) C.add('error', 'A4', 'Tanda "=" hanya di akhir sandi.', [eqInside.i]);

  result.parsed = { jenis, icao, issueMs, header, nil: false, cnl: false };

  // NIL
  if (tk(k) && tk(k).text === 'NIL') {
    C.check('A3');
    tk(k).role = 'ident';
    result.parsed.nil = true;
    if (body.length > k + 1) C.add('error', 'A3', 'Tidak boleh ada kelompok lain setelah NIL.', body.slice(k + 1).map((t) => t.i));
    return finalize(result, C, { icao, jenis, issueMs });
  }

  // ── B. Validitas
  C.check('B1');
  let startMs = null; let endMs = null;
  if (tk(k) && /^\d{4}\/\d{4}$/.test(tk(k).text)) {
    const t = tk(k); t.role = 'time';
    const [a, b] = t.text.split('/');
    const d1 = +a.slice(0, 2); const h1 = +a.slice(2); const d2 = +b.slice(0, 2); const h2 = +b.slice(2);
    if (h1 > 23) C.add('error', 'B1', `Jam awal validitas ${pad2(h1)} tidak valid (jam 24 hanya untuk akhir periode).`, [t.i]);
    if (h2 > 24) C.add('error', 'B1', `Jam akhir validitas ${pad2(h2)} tidak valid.`, [t.i]);
    if (h1 <= 23 && h2 <= 24) {
      startMs = resolveDdhh(d1, h1, 0, issueMs || (Number.isFinite(opts.refMs) ? opts.refMs : nowMs));
      endMs = startMs != null ? resolveDdhh(d2, h2, 0, startMs + 12 * HOUR) : null;
      if (startMs == null || endMs == null) C.add('error', 'B1', `Tanggal validitas ${t.text} tidak valid.`, [t.i]);
    }
    if (startMs != null && endMs != null) {
      const dur = (endMs - startMs) / HOUR;
      const ad = AERODROME_BY_ICAO[icao];
      if (dur <= 0) C.add('error', 'B1', 'Akhir validitas harus setelah awal validitas.', [t.i]);
      else if (jenis === 'TAF') {
        if (ad && dur !== ad.validityHours) C.add('error', 'B1', `Periode validitas ${dur} jam; ${icao} memakai TAF ${ad.validityHours} jam (Lampiran 22), mis. ${fmtDdhh(startMs)}/${fmtDdhh(startMs + ad.validityHours * HOUR)}.`, [t.i]);
        if (h1 % 6 !== 0) C.add('error', 'B1', `Awal validitas TAF biasa harus jam 00, 06, 12, atau 18 UTC (Tabel I), bukan ${pad2(h1)}.`, [t.i]);
      } else {
        C.check('B2');
        if (dur > 24) C.add('error', 'B2', `Periode ${jenis} melebihi 24 jam; periode ${jenis} adalah sisa periode TAF.`, [t.i]);
        if (h2 % 6 !== 0) C.add('warning', 'B2', `Akhir periode ${jenis} biasanya sama dengan akhir TAF yang digantikan (jam 00/06/12/18), bukan ${pad2(h2)}.`, [t.i]);
        if (issueMs != null && startMs < Math.floor(issueMs / HOUR) * HOUR) C.add('error', 'B2', `Awal periode ${jenis} (${fmtDdhh(startMs)}) sebelum jam terbit; periode ${jenis} dimulai dari sisa periode TAF.`, [t.i]);
      }
      if (h2 === 24) C.add('error', 'B1', `Akhir periode jam 24.00 UTC disandi tanggal berikutnya + 00 → ${fmtDdhh(endMs)} (catatan 12.h.1).`, [t.i]);
    }
    k += 1;
  } else {
    C.add('error', 'B1', 'Periode validitas Y1Y1G1G1/Y2Y2G2G2 (mis. 1518/1618) tidak ditemukan.', tk(k) ? [tk(k).i] : []);
  }
  Object.assign(result.parsed, { startMs, endMs });

  // CNL
  if (tk(k) && tk(k).text === 'CNL') {
    C.check('A3');
    tk(k).role = 'ident';
    result.parsed.cnl = true;
    if (body.length > k + 1) C.add('error', 'A3', 'Tidak boleh ada kelompok lain setelah CNL.', body.slice(k + 1).map((t) => t.i));
    return finalize(result, C, { icao, jenis, issueMs, startMs, endMs });
  }

  // ── Pecah grup awal + kelompok perubahan
  const isChangeStart = (t) => t && (t.text === 'BECMG' || t.text === 'TEMPO' || /^FM\d{6}$/.test(t.text) || /^PROB\d{2}$/.test(t.text));
  const segments = [];
  let cur = { kind: 'BASE', head: [], tokens: [] };
  while (k < body.length) {
    const t = body[k];
    if (isChangeStart(t)) {
      segments.push(cur);
      cur = { kind: null, head: [], tokens: [] };
      if (/^PROB\d{2}$/.test(t.text)) {
        cur.prob = parseInt(t.text.slice(4), 10); cur.head.push(t); t.role = 'change'; k += 1;
        if (body[k] && (body[k].text === 'TEMPO' || body[k].text === 'BECMG' || /^FM\d{6}$/.test(body[k].text))) {
          cur.kind = body[k].text.startsWith('FM') ? 'FM' : body[k].text; cur.head.push(body[k]); body[k].role = 'change';
          if (cur.kind === 'FM') cur.fmTok = body[k];
          k += 1;
        } else cur.kind = 'PROB';
      } else if (t.text.startsWith('FM')) {
        cur.kind = 'FM'; cur.fmTok = t; cur.head.push(t); t.role = 'change'; k += 1;
      } else {
        cur.kind = t.text; cur.head.push(t); t.role = 'change'; k += 1;
      }
      if (cur.kind !== 'FM') {
        const pt = body[k];
        if (pt && /^\d{4}\/\d{4}$/.test(pt.text)) { cur.periodTok = pt; pt.role = 'time'; k += 1; }
        else if (pt && /^\d{4}\/\d{2}$/.test(pt.text) && body[k + 1] && /^\d{2}$/.test(body[k + 1].text)) {
          C.add('error', 'A5', `Ada spasi di dalam periode waktu "${pt.text} ${body[k + 1].text}" → tulis ${pt.text}${body[k + 1].text}.`, [pt.i, body[k + 1].i], { suggestion: { join: [pt.i, body[k + 1].i] } });
          cur.periodTok = { ...pt, text: pt.text + body[k + 1].text, i: pt.i };
          pt.role = 'time'; body[k + 1].role = 'time';
          k += 2;
        } else {
          C.add('error', 'I1', `Kelompok ${cur.head.map((h) => h.text).join(' ')} harus diikuti periode YYGG/YeYeGeGe.`, cur.head.map((h) => h.i));
        }
      }
      continue;
    }
    cur.tokens.push(t);
    k += 1;
  }
  segments.push(cur);

  // ── Grup awal
  const base = segments[0];
  const baseLabel = 'grup awal';
  const baseEl = parseElements(base.tokens, { label: baseLabel }, C);
  C.check('E3');
  if (baseEl.nsw) C.add('error', 'E3', 'NSW hanya dipakai pada kelompok perubahan untuk mengakhiri cuaca signifikan.', [baseEl.nswTok]);
  if (!baseEl.wind) C.add('error', 'C1', 'Grup awal wajib memuat angin permukaan (mis. 12008KT).', base.tokens[0] ? [base.tokens[0].i] : []);
  if (baseEl.vis == null && !baseEl.cavok) C.add('error', 'D1', 'Grup awal wajib memuat visibilitas atau CAVOK.', []);
  if (!baseEl.cavok && !baseEl.clouds.length && !baseEl.nsc && !baseEl.vv) C.add('error', 'F1', 'Grup awal wajib memuat awan, VV, atau NSC (atau CAVOK).', []);

  // Suhu
  baseEl.temps.forEach((tp) => {
    if (startMs == null) return;
    const tMs = resolveDdhh(tp.day, tp.hour, 0, startMs + 12 * HOUR);
    if (tMs == null || tMs < startMs || tMs > endMs) C.add('error', 'H1', `Waktu ${tp.which} (${pad2(tp.day)}${pad2(tp.hour)}Z) di luar periode validitas.`, [tp.token]);
  });

  let prevailing = stateFromElements(baseEl);
  result.groups.push({ kind: 'BASE', label: 'AWAL', startMs, endMs, tokens: [...base.tokens.map((t) => t.i)], text: base.tokens.map((t) => t.text).join(' ') });
  consistencyChecks(prevailing, baseLabel, baseEl, C);

  // ── Kelompok perubahan
  const changes = segments.slice(1);
  C.check('I1'); C.check('I2'); C.check('I5'); C.check('I6'); C.check('I7'); C.check('J1');
  const nChange = changes.length;
  if (nChange > 5) C.add('warning', 'I5', `Ada ${nChange} kelompok perubahan; SOP: jumlah indikator perubahan dipertahankan minimum (tidak melebihi 5).`, changes.slice(5).flatMap((s) => s.head.map((h) => h.i)));
  if (nChange > 0 && nChange <= 5) C.check('I5');

  const becmgSpans = [];
  let lastStart = startMs;
  changes.forEach((seg, idx) => {
    const headText = seg.head.map((h) => h.text).join(' ');
    const label = `${headText}${seg.periodTok ? ` ${seg.periodTok.text}` : ''}`;
    const headIdx = seg.head.map((h) => h.i);

    // PROB
    if (seg.prob != null) {
      C.check('I4');
      if (seg.prob !== 30 && seg.prob !== 40) {
        C.add('error', 'I4', `PROB${pad2(seg.prob)} tidak dipakai: hanya PROB30 atau PROB40. Peluang ≥50% gunakan BECMG/TEMPO/FM; <30% tidak dicantumkan.`, [seg.head[0].i]);
      }
      if (seg.kind === 'BECMG' || seg.kind === 'FM') C.add('error', 'I4', `PROB tidak boleh dikombinasikan dengan ${seg.kind}.`, headIdx);
    }

    // Periode
    let gStart = null; let gEnd = null;
    if (seg.kind === 'FM') {
      const m = seg.fmTok.text.match(/^FM(\d{2})(\d{2})(\d{2})$/);
      const d = +m[1]; const h = +m[2]; const mi = +m[3];
      if (h > 23 || mi > 59) C.add('error', 'I1', `Waktu ${seg.fmTok.text} tidak valid.`, [seg.fmTok.i]);
      else if (startMs != null) gStart = resolveDdhh(d, h, mi, startMs + 12 * HOUR);
      gEnd = endMs;
      if (gStart != null && startMs != null && (gStart <= startMs || gStart >= endMs)) {
        C.add('error', 'I2', `${seg.fmTok.text} di luar periode validitas TAF (${fmtDdhh(startMs)}/${fmtDdhh(endMs)}).`, [seg.fmTok.i]);
      }
    } else if (seg.periodTok) {
      const [a, b] = seg.periodTok.text.split('/');
      const d1 = +a.slice(0, 2); const h1 = +a.slice(2); const d2 = +b.slice(0, 2); const h2 = +b.slice(2);
      if (h1 > 23 || h2 > 24) C.add('error', 'I1', `Periode ${seg.periodTok.text} tidak valid.`, [seg.periodTok.i]);
      else if (startMs != null) {
        gStart = resolveDdhh(d1, h1, 0, startMs + 12 * HOUR);
        gEnd = gStart != null ? resolveDdhh(d2, h2, 0, gStart + 2 * HOUR) : null;
        if (gStart == null || gEnd == null) C.add('error', 'I1', `Tanggal periode ${seg.periodTok.text} tidak valid.`, [seg.periodTok.i]);
        else {
          if (h2 === 24) C.add('error', 'I1', `Akhir periode jam 24.00 UTC disandi tanggal berikutnya + 00 → ${fmtDdhh(gStart)}/${fmtDdhh(gEnd)} (catatan 12.h.1).`, [seg.periodTok.i]);
          if (gEnd <= gStart) C.add('error', 'I1', `Akhir periode ${seg.periodTok.text} harus setelah awalnya.`, [seg.periodTok.i]);
          if (gStart < startMs || gEnd > endMs) {
            C.add('error', 'I2', `Periode ${seg.periodTok.text} di luar validitas TAF (${fmtDdhh(startMs)}/${fmtDdhh(endMs)}).`, [seg.periodTok.i]);
          }
          const dur = (gEnd - gStart) / HOUR;
          if (seg.kind === 'BECMG') {
            C.check('I3');
            if (dur < 1 || dur > 4) C.add('error', 'I3', `Durasi BECMG ${seg.periodTok.text} = ${dur} jam; harus 1–4 jam (umumnya 2 jam).`, [seg.periodTok.i]);
          }
        }
      }
    }

    // Urutan kronologis & tumpang tindih
    if (gStart != null) {
      if (lastStart != null && gStart < lastStart) C.add('warning', 'I6', `${label} lebih awal dari kelompok sebelumnya; tulis kelompok perubahan berurutan waktu.`, headIdx);
      lastStart = gStart;
      if (seg.kind === 'BECMG' || seg.kind === 'FM') {
        const s1 = gStart; const e1 = seg.kind === 'FM' ? gStart : gEnd;
        const clash = becmgSpans.find((sp) => s1 < sp.e && e1 > sp.s);
        if (clash) C.add('warning', 'I6', `${label} tumpang tindih dengan ${clash.label}.`, headIdx);
        if (seg.kind === 'BECMG') becmgSpans.push({ s: s1, e: e1, label });
      }
    }

    // Unsur
    const el = parseElements(seg.tokens, { label }, C);
    const hasAny = el.wind || el.vis != null || el.cavok || el.wx.length || el.nsw || el.clouds.length || el.nsc || el.vv;
    if (!hasAny) C.add('error', 'I7', `${label} tidak memuat unsur cuaca yang berubah.`, headIdx);
    if (el.temps.length) C.add('error', 'H1', `Kelompok suhu hanya di grup awal (${label}).`, el.temps.map((t) => t.token));
    if (seg.kind === 'FM') {
      if (!el.wind || (el.vis == null && !el.cavok) || (!el.cavok && !el.clouds.length && !el.nsc && !el.vv)) {
        C.add('error', 'I1', `${label}: FM menggantikan seluruh kondisi sebelumnya — wajib memuat angin, visibilitas/CAVOK, dan awan/NSC.`, headIdx);
      }
    }

    const next = seg.kind === 'FM' ? stateFromElements(el) : stateFromElements(el, prevailing);
    if (el.nsw && !prevailing.wx.length) C.add('warning', 'E3', `${label}: NSW padahal sebelumnya tidak ada cuaca signifikan.`, [el.nswTok]);

    if (hasAny) {
      const reasons = compareStates(prevailing, next);
      if (!reasons.length) C.add('warning', 'J1', `${label} tidak memenuhi kriteria perubahan signifikan 12.i (angin, visibilitas, cuaca, awan) dibandingkan kondisi sebelumnya.`, headIdx);
      result.groups.push({
        kind: seg.prob ? `PROB${seg.prob}${seg.kind !== 'PROB' ? ` ${seg.kind}` : ''}` : seg.kind,
        label: CHANGE_LABEL[seg.kind] || seg.kind,
        prob: seg.prob || null,
        startMs: gStart,
        endMs: gEnd,
        tokens: [...headIdx, ...(seg.periodTok ? [seg.periodTok.i] : []), ...seg.tokens.map((t) => t.i)],
        text: seg.tokens.map((t) => t.text).join(' '),
        reasons,
      });
    }
    consistencyChecks(next, label, el, C);
    if (seg.kind === 'BECMG' || seg.kind === 'FM') prevailing = next;
    void idx;
  });

  result.parsed.baseState = stateFromElements(baseEl);
  return finalize(result, C, { icao, jenis, issueMs, startMs, endMs, nowMs, baseEl });
}

function consistencyChecks(state, label, el, C) {
  C.check('E4'); C.check('F4');
  const v = visOf(state);
  const wx = state.wx || [];
  const wxTok = el.wx.map((w) => w.token);
  // Hanya periksa unsur yang diubah oleh kelompok ini (hindari temuan berulang dari kondisi warisan).
  const touchesVisWx = el.vis != null || el.cavok || el.wx.length > 0;
  const touchesTs = el.wx.some((w) => w.code.includes('TS')) || ((el.clouds.length || el.nsc || el.vv) && wx.some((c) => c.includes('TS')));
  if (v != null && touchesVisWx) {
    if (wx.some((c) => /^(FZ)?FG$/.test(c.replace(/^[+-]/, ''))) && v >= 1000) C.add('warning', 'E4', `FG (kabut) mengurangi visibilitas < 1.000 m, tetapi visibilitas ${fmtVis(v)} (${label}).`, wxTok);
    if (wx.includes('BR') && (v < 1000 || v > 5000)) C.add('warning', 'E4', `BR (halimun) untuk visibilitas 1.000–5.000 m, tetapi visibilitas ${fmtVis(v)} (${label}).`, wxTok);
    ['HZ', 'FU', 'DU', 'SA'].forEach((code) => {
      if (wx.includes(code) && v > 5000) C.add('warning', 'E4', `${code} mengurangi visibilitas ≤ 5.000 m, tetapi visibilitas ${fmtVis(v)} (${label}).`, wxTok);
    });
  }
  if (touchesTs && wx.some((c) => c.includes('TS')) && !state.clouds.some((c) => c.type === 'CB')) {
    C.add('warning', 'F4', `Badai guntur (TS) tanpa awan CB pada ${label}; cantumkan lapisan CB (mis. FEW018CB).`, wxTok.length ? wxTok : el.tokens.slice(0, 1));
  }
}

// ── Waktu terbit & jendela kirim (K1, K2) ───────────────────────────────────────────────────
function timingChecks(ctx, C) {
  const { jenis, issueMs, startMs, nowMs } = ctx;
  if (issueMs == null || startMs == null) return { late: false };
  C.check('K1'); C.check('K2');
  let late = false;
  if (jenis === 'TAF') {
    const lead = (startMs - issueMs) / 60000;
    if (lead > 60) C.add('warning', 'K2', `Waktu terbit ${fmtHm(issueMs)} UTC lebih dari 1 jam sebelum awal validitas (${fmtHm(startMs)} UTC). SOP: TAF diterbitkan 1 jam sebelum validitas.`, []);
    if (lead < 0) C.add('warning', 'K2', `Waktu terbit ${fmtHm(issueMs)} UTC setelah awal validitas ${fmtHm(startMs)} UTC.`, []);
    const open = startMs - 60 * 60000; const close = startMs - 45 * 60000;
    if (Math.abs(nowMs - startMs) <= 12 * HOUR) {
      if (nowMs < open) C.add('info', 'K1', `Jendela kirim TAF validitas ${fmtHm(startMs)} UTC: ${fmtHm(open)}–${fmtHm(close)} UTC (belum dibuka).`, []);
      else if (nowMs > close) {
        late = true;
        C.add('warning', 'K1', `Lewat batas kirim ${fmtHm(close)} UTC (jendela ${fmtHm(open)}–${fmtHm(close)} UTC). TAF terlambat dikirim dengan heading RRA (14.c).`, []);
      }
    }
  }
  if (issueMs - nowMs > 2 * HOUR) C.add('info', 'K2', `Waktu terbit ${fmtTglJam(issueMs)} masih jauh di depan jam sekarang.`, []);
  return { late };
}

// ── Terjemahan bahasa Indonesia ─────────────────────────────────────────────────────────────
const PHEN_ID = {
  DZ: 'gerimis', RA: 'hujan', SN: 'salju', SG: 'butiran salju', PL: 'butiran es', GR: 'hujan es', GS: 'hujan es kecil',
  FG: 'kabut', BR: 'halimun (mist)', SA: 'pasir', DU: 'debu', HZ: 'udara kabur (haze)', FU: 'asap', VA: 'abu vulkanik',
  PO: 'pusaran debu/pasir', SQ: 'squall (angin kencang tiba-tiba)', FC: 'awan corong (funnel cloud)', DS: 'badai debu', SS: 'badai pasir',
};
function wxToId(code) {
  if (code === 'NSW') return 'cuaca signifikan berakhir (NSW)';
  const m = code.match(WX_RE);
  if (!m) return code;
  const [, inten, , desc, phen] = m;
  const parts = [];
  const precip = phen && PRECIP_RE.test(phen);
  const phenText = phen ? (phen.match(/DZ|RA|SN|SG|PL|GR|GS/g) || [phen]).map((p) => PHEN_ID[p] || p).join(' dan ') : '';
  if (precip) {
    const lvl = inten === '-' ? 'ringan' : inten === '+' ? 'lebat' : 'sedang';
    let txt = `${phenText} ${lvl}`;
    if (desc === 'SH') txt += ' berupa shower';
    if (desc === 'FZ') txt += ' beku';
    if (desc === 'TS') txt += ' disertai badai guntur';
    parts.push(txt);
  } else if (desc === 'TS' && !phen) parts.push('badai guntur');
  else {
    const dmap = { MI: 'dangkal', BC: 'berbercak', PR: 'sebagian', DR: 'melayang rendah', BL: 'berhembus', FZ: 'beku' };
    parts.push(`${phenText}${dmap[desc] ? ` ${dmap[desc]}` : ''}`);
  }
  return parts.join(' ');
}

function elementsToId(text) {
  const out = [];
  const clouds = [];
  String(text || '').split(/\s+/).filter(Boolean).forEach((t) => {
    const c = classify(t);
    if (c.kind === 'wind' && !c.badUnit) {
      const ff = parseInt(String(c.ffRaw).replace('P', ''), 10);
      if (ff === 0) out.push('angin tenang');
      else {
        let s = c.dir === 'VRB' ? `angin bervariasi ${ff} knot` : `angin dari ${String(c.dir).padStart(3, '0')}° kecepatan ${ff} knot`;
        if (c.gRaw) s += ` dengan hembusan hingga ${String(c.gRaw).replace('P', '')} knot`;
        out.push(s);
      }
    } else if (c.kind === 'cavok') out.push('CAVOK (jarak pandang ≥10 km, tanpa awan di bawah 5.000 ft dan tanpa CB/TCU, tanpa cuaca signifikan)');
    else if (c.kind === 'vis') out.push(`jarak pandang ${c.value === 9999 ? '10 km atau lebih' : c.value >= 5000 ? `${c.value / 1000} km` : `${c.value.toLocaleString('id-ID')} m`}`);
    else if (c.kind === 'wx') out.push(wxToId(c.code));
    else if (c.kind === 'nsw') out.push('cuaca signifikan berakhir (NSW)');
    else if (c.kind === 'nsc') out.push('tidak ada awan signifikan (NSC)');
    else if (c.kind === 'vv') out.push(c.h == null ? 'visibilitas vertikal tidak dapat ditentukan' : `visibilitas vertikal ${c.h.toLocaleString('id-ID')} kaki`);
    else if (c.kind === 'cloud') {
      const jenis = c.type === 'CB' ? ' Cumulonimbus' : c.type === 'TCU' ? ' Towering Cumulus' : '';
      clouds.push(`${c.amt} (${AMOUNT_OKTA[c.amt]})${jenis} pada ${c.h.toLocaleString('id-ID')} kaki`);
    } else if (c.kind === 'temp') out.push(`suhu ${c.which === 'TX' ? 'maksimum' : 'minimum'} ${c.value}°C pada tanggal ${c.day} jam ${pad2(c.hour)}.00 UTC`);
  });
  if (clouds.length) out.push(`awan ${clouds.join(', ')}`);
  return out.join(', ');
}

function translate(result, ctx) {
  const { icao, jenis, issueMs, startMs, endMs } = ctx;
  const ad = AERODROME_BY_ICAO[icao];
  const nama = ad ? `Bandar Udara ${ad.name} (${icao})` : `bandar udara ${icao || '-'}`;
  const jenisTxt = jenis === 'AMD' ? 'TAF amandemen' : jenis === 'COR' ? 'TAF koreksi' : 'Prakiraan cuaca bandar udara (TAF)';
  const lines = [];
  let head = `${jenisTxt} ${nama}`;
  if (issueMs != null) head += `, diterbitkan ${fmtTglJam(issueMs)}`;
  if (result.parsed?.nil) return `${head}: TAF tidak tersedia (NIL).`;
  if (startMs != null && endMs != null) head += `, berlaku ${fmtTglJam(startMs)} sampai ${fmtTglJam(endMs)}`;
  if (result.parsed?.cnl) return `${head}: TAF dibatalkan (CNL).`;
  lines.push(`${head}.`);
  result.groups.forEach((g) => {
    const isi = elementsToId(g.text);
    if (g.kind === 'BASE') { lines.push(`Kondisi umum: ${isi || '-'}.`); return; }
    const per = g.startMs != null && g.endMs != null ? `${fmtTglJam(g.startMs)} – ${fmtHm(g.endMs)} UTC` : '';
    const probTxt = g.prob ? `Peluang ${g.prob}% ` : '';
    if (g.kind.endsWith('BECMG')) lines.push(`Berangsur-angsur antara ${per} menjadi: ${isi}.`);
    else if (g.kind.endsWith('TEMPO')) lines.push(`${probTxt}${probTxt ? 's' : 'S'}ementara (kurang dari 1 jam setiap kejadian) antara ${per}: ${isi}.`);
    else if (g.kind === 'FM') lines.push(`Mulai ${g.startMs != null ? fmtTglJam(g.startMs) : ''}: ${isi}.`);
    else lines.push(`${probTxt}antara ${per}: ${isi}.`);
  });
  return lines.join('\n');
}

// ── Buletin siap kirim ──────────────────────────────────────────────────────────────────────
function suggestBbb(jenis, late) {
  if (jenis === 'AMD') return 'AAA';
  if (jenis === 'COR') return 'CCA';
  if (late) return 'RRA';
  return '';
}

function buildBulletin({ icao, issueMs, normalized, bbb }) {
  const ad = AERODROME_BY_ICAO[icao];
  if (!ad || issueMs == null || !normalized) return null;
  const d = new Date(issueMs);
  const time = `${pad2(d.getUTCDate())}${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}`;
  const heading = `${ad.heading} ${icao} ${time}${bbb ? ` ${bbb}` : ''}`;
  return { heading, ttaaii: ad.heading, time, bbb: bbb || '', text: `${heading}\n${normalized}` };
}

// ── Finalisasi ──────────────────────────────────────────────────────────────────────────────
function finalize(result, C, ctx = {}) {
  const bodyTokens = result.tokens.filter((t) => t.role !== 'header');
  result.normalized = bodyTokens.length ? `${bodyTokens.map((t) => t.text).join(' ')}=` : '';

  let late = false;
  if (ctx.issueMs !== undefined) {
    ({ late } = timingChecks({ ...ctx, nowMs: ctx.nowMs ?? Date.now() }, C));
    result.translation = translate(result, ctx);
  }
  const bbb = suggestBbb(ctx.jenis, late);
  result.bulletin = buildBulletin({ icao: ctx.icao, issueMs: ctx.issueMs, normalized: result.normalized, bbb });
  if (result.bulletin) result.bulletin.suggestedBbb = bbb;

  // Sorotan level per token
  const rank = { error: 3, warning: 2, info: 1 };
  result.issues.forEach((iss) => {
    iss.tokens.forEach((ti) => {
      const t = result.tokens[ti];
      if (t && (rank[iss.level] || 0) > (rank[t.level] || 0)) t.level = iss.level;
    });
  });
  const flagged = new Set(result.issues.filter((i) => i.level !== 'info').map((i) => i.rule));
  result.passed = [...C.ran].filter((r) => !flagged.has(r)).sort().map((r) => ({ rule: r, ...RULES[r] }));
  result.summary = {
    error: result.issues.filter((i) => i.level === 'error').length,
    warning: result.issues.filter((i) => i.level === 'warning').length,
    info: result.issues.filter((i) => i.level === 'info').length,
    passed: result.passed.length,
  };
  const order = { error: 0, warning: 1, info: 2 };
  result.issues.sort((a, b) => order[a.level] - order[b.level]);
  if (result.parsed) {
    result.parsed.startIso = result.parsed.startMs != null ? new Date(result.parsed.startMs).toISOString() : null;
    result.parsed.endIso = result.parsed.endMs != null ? new Date(result.parsed.endMs).toISOString() : null;
    result.parsed.issueIso = result.parsed.issueMs != null ? new Date(result.parsed.issueMs).toISOString() : null;
    if (result.parsed.startMs != null) {
      const h = new Date(result.parsed.startMs).getUTCHours();
      const slotMs = result.parsed.startMs - (h % 6) * HOUR;
      result.parsed.slot = { tanggal: fmtYmd(slotMs), jam: pad2(new Date(slotMs).getUTCHours()) };
    }
  }
  return result;
}

/**
 * Tambahkan temuan konteks (L1 METAR terakhir, M1 TAF slot yang sama) ke hasil validateTaf.
 * metar: { sandi, observedAt } | null; slotTaf: { sandi, forecaster } | null (TAF tersimpan di slot yang sama).
 */
function applyContext(result, { metar, slotTaf } = {}) {
  const P = result.parsed;
  if (!P || P.nil) return result;
  const push = (level, rule, message) => result.issues.push({ level, rule, ref: RULES[rule].ref, message, tokens: [] });
  const ran = new Set(result.passed.map((x) => x.rule));
  const context = { metar: null, slotTaf: null };

  if (metar && metar.sandi && P.baseState && !P.cnl) {
    const ms = parseMetarState(metar.sandi);
    const reasons = compareStates(ms, P.baseState);
    context.metar = { ...metar, reasons };
    if (reasons.length) push('warning', 'L1', `Kondisi awal TAF berbeda signifikan dari METAR terakhir (${reasons.join('; ')}). SOP 11.d: TAF diterbitkan dengan mempertimbangkan METAR saat itu.`);
    else ran.add('L1');
  }

  if (slotTaf && slotTaf.sandi) {
    const prev = validateTaf(slotTaf.sandi, { nowMs: P.issueMs ?? Date.now() });
    const pp = prev.parsed || {};
    const same = prev.normalized === result.normalized;
    context.slotTaf = { ...slotTaf, normalized: prev.normalized, same, jenis: pp.jenis || null };
    if (P.jenis === 'TAF') {
      if (!same) push('info', 'M1', `Slot ${P.slot?.tanggal} ${P.slot?.jam} UTC di Data TAF sudah berisi TAF lain; menyimpan akan meminta konfirmasi untuk menimpa.`);
    } else if (!same && pp.startMs != null && pp.endMs != null && P.startMs != null) {
      if (P.endMs !== pp.endMs) push('error', 'M1', `Akhir periode ${P.jenis} (${fmtDdhh(P.endMs)}) harus sama dengan akhir TAF yang digantikan (${fmtDdhh(pp.endMs)}).`);
      if (P.startMs < pp.startMs || P.startMs >= pp.endMs) push('error', 'M1', `Awal periode ${P.jenis} (${fmtDdhh(P.startMs)}) harus di dalam periode TAF yang digantikan (${fmtDdhh(pp.startMs)}/${fmtDdhh(pp.endMs)}).`);
      if (P.jenis === 'COR') {
        const a = new Set(prev.normalized.replace(/=$/, '').split(' '));
        const b = new Set(result.normalized.replace(/=$/, '').split(' '));
        context.slotTaf.removed = [...a].filter((x) => !b.has(x) && !['TAF', 'COR', 'AMD'].includes(x));
        context.slotTaf.added = [...b].filter((x) => !a.has(x) && !['TAF', 'COR', 'AMD'].includes(x));
        push('info', 'M1', 'TAF COR hanya untuk memperbaiki kesalahan penulisan (sintaksis), bukan perubahan kondisi meteorologi (11.m). Periksa perbedaan dengan TAF sebelumnya.');
      }
      if (!result.issues.some((i) => i.rule === 'M1' && i.level === 'error')) ran.add('M1');
    }
  } else if (P.jenis !== 'TAF') {
    push('info', 'M1', `TAF yang digantikan untuk slot ${P.slot?.tanggal || '-'} ${P.slot?.jam || ''} UTC tidak ditemukan di Data TAF; periode ${P.jenis} tidak dapat dibandingkan.`);
  }

  result.context = context;
  const flagged = new Set(result.issues.filter((i) => i.level !== 'info').map((i) => i.rule));
  result.passed = [...ran].filter((r) => !flagged.has(r)).sort().map((r) => ({ rule: r, ...RULES[r] }));
  const order = { error: 0, warning: 1, info: 2 };
  result.issues.sort((x, y) => order[x.level] - order[y.level]);
  result.summary = {
    error: result.issues.filter((i) => i.level === 'error').length,
    warning: result.issues.filter((i) => i.level === 'warning').length,
    info: result.issues.filter((i) => i.level === 'info').length,
    passed: result.passed.length,
  };
  return result;
}

/** Unsur kondisi dari sandi METAR/SPECI (untuk dibandingkan dengan grup awal TAF). */
function parseMetarState(sandi) {
  const C = makeCollector();
  const toks = tokenize(sandi);
  const keep = [];
  for (const t of toks) {
    if (['NOSIG', 'BECMG', 'TEMPO', 'RMK'].includes(t.text)) break;
    const c = classify(t.text);
    if (['wind', 'vis', 'cavok', 'wx', 'cloud', 'nsc', 'vv'].includes(c.kind)) keep.push(t);
    else if (['NCD', 'SKC'].includes(t.text)) keep.push({ ...t, text: 'NSC' });
  }
  keep.forEach((t, idx) => { t.i = idx; });
  const el = parseElements(keep, { label: 'METAR' }, C);
  return stateFromElements(el);
}

module.exports = {
  TAF_AERODROMES,
  AERODROME_BY_ICAO,
  RULES,
  validateTaf,
  applyContext,
  compareStates,
  parseMetarState,
  buildBulletin,
  tokenize,
  fmtDdhh,
  // dipakai juga oleh utils/metarValidator.js
  resolveDdhh,
  wxToId,
  elementsToId,
};
