/**
 * GenME45 — sandi SYNOP per jam → baris formulir ME.45.
 * Acuan: Peraturan BMKG No. 10/2026 Lampiran II (sandi SYNOP) dan Lampiran IV huruf B (ME.45).
 * Isi kolom = angka sandi apa adanya ("/" ikut ditulis); yang tidak dilaporkan dikosongkan.
 */
const pad2 = (n) => String(n).padStart(2, '0');

/** Kolom formulir, urut seperti Excel ME45 stasiun (LT memang kosong). */
const COLUMNS = [
  ['year', 'Year'], ['month', 'Month'], ['day', 'Day'], ['lt', 'LT'], ['gmt', 'GMT'],
  ['td', 'TdTdTd'], ['n', 'N'], ['dd', 'dd'], ['ff', 'ff'], ['vv', 'VV'], ['ww', 'ww'], ['w1', 'w1'], ['w2', 'w2'],
  ['qff', 'QFF'], ['t', 'TtTtTt'], ['nh', 'Nh'], ['cl', 'CL'], ['h', 'h'], ['cm', 'CM'], ['ch', 'CH'],
  ['ns1', 'Ns'], ['c1', 'C'], ['hs1', 'hshs'], ['ns2', 'Ns'], ['c2', 'C'], ['hs2', 'hshs'],
  ['top0', '0'], ['topC', 'C'], ['topH', 'hshs'], ['oroC', 'C'], ['da', 'Da'], ['ec', 'ec'],
  ['uu', 'UU'], ['qfe', 'QFE'], ['tw', 'TwTwTw'], ['rrr', 'RRR'], ['tr', 'tR'], ['tx', 'TxTxTx'], ['tn', 'TnTnTn'],
  ['eee', 'EEE'], ['f24', 'F24F24'], ['sss', 'SSS'], ['e', 'E'], ['dl', 'DL'], ['dm', 'DM'], ['dh', 'DH'],
  ['p24', 'P24P24P24'], ['iw', 'iW'], ['ix', 'iX'], ['ir', 'iR'], ['ie', 'iE'],
].map(([key, label]) => ({ key, label }));

/** Kolom Peraturan BMKG No. 10/2026 yang tidak ada di Excel stasiun. */
const EXTRA_COLUMNS = [
  { key: 'ww2', label: '(ww)' }, { key: 'r24', label: 'R24R24R24R24' }, { key: 'appp', label: 'aPPP' },
];

const GROUP = /^[\d/]{5}$/;
// Pengenal kelompok radiasi WMO; nilai radiasi ada di kelompok sesudahnya.
const RADIATION_FLAG = /^55[45]0[78]$/;

/**
 * @param {string} text sandi SYNOP (heading GTS boleh ada)
 * @returns {{ cells: Object, notes: string[], day: string, hour: string, wmo: string }|null} null bila bukan SYNOP
 */
function decodeSynop(text) {
  const raw = String(text || '').replace(/\s+/g, ' ').trim();
  const m = raw.match(/AAXX (\d{2})(\d{2})([\d/]) (\d{5}) (.+)$/);
  if (!m || /^NIL\b/.test(m[5])) return null;
  const [, day, hour, iw, wmo, body] = m;
  const notes = [];
  if (!body.endsWith('=')) notes.push('Sandi tidak diakhiri "=".');
  const [s1Text, s3Text = ''] = body.replace(/=.*$/, '').trim().split(/\s+333(?:\s+|$)/);
  const clean = (part) => part.split(' ').filter(Boolean).filter((g) => {
    if (GROUP.test(g)) return true;
    notes.push(`Kelompok "${g}" tidak dikenali.`);
    return false;
  });
  const s1 = clean(s1Text);
  const s3 = clean(s3Text.split(/\s+555(?:\s+|$)/)[0]);
  const c = { iw };

  // Seksi 1: iRixhVV Nddff [00fff], lalu kelompok 1–9 berurutan.
  if (s1.length < 2) return null;
  const [g1, g2] = s1;
  c.ir = g1[0]; c.ix = g1[1]; c.h = g1[2]; c.vv = g1.slice(3);
  c.n = g2[0]; c.dd = g2.slice(1, 3); c.ff = g2.slice(3);
  let rest = s1.slice(2);
  if (c.ff === '99' && rest[0]?.startsWith('00')) {
    c.ff = 'XX';
    notes.push(`Kecepatan angin ${Number(rest[0].slice(2))} knot: tulis di catatan bawah formulir.`);
    rest = rest.slice(1);
  }
  let rain1 = null;
  let last = '0';
  for (const g of rest) {
    if (g[0] <= last) { notes.push(`Kelompok ${g} di seksi 1 tidak urut atau ganda, dilewati.`); continue; }
    last = g[0];
    const v = g.slice(1);
    if (last === '1') c.t = signed(v, notes, g);
    else if (last === '2') { if (v[0] !== '9') c.td = signed(v, notes, g); }
    else if (last === '3') c.qfe = v;
    else if (last === '4') c.qff = v;
    else if (last === '5') c.appp = v;
    else if (last === '6') rain1 = v;
    else if (last === '7') { c.ww = v.slice(0, 2); c.w1 = v[2]; c.w2 = v[3]; }
    else if (last === '8') { [c.nh, c.cl, c.cm, c.ch] = v; }
  }

  // Seksi 3.
  let rain3 = null;
  let sun = false;
  let layers = 0;
  for (let i = 0; i < s3.length; i += 1) {
    const g = s3[i];
    const v = g.slice(1);
    if (RADIATION_FLAG.test(g)) { if (s3[i + 1]) { c.f24 = s3[i + 1].slice(1); i += 1; } }
    else if (g[0] === '1') c.tx = signed(v, notes, g);
    else if (g[0] === '2') { if (sun) c.f24 = v; else c.tn = signed(v, notes, g); } // j5F24 (j5 = 2) selalu setelah 55SSS
    else if (g.startsWith('55')) { c.sss = g.slice(2); sun = true; }
    else if (g.startsWith('56')) { [c.dl, c.dm, c.dh] = g.slice(2); }
    else if (g.startsWith('57')) {
      if (c.oroC) notes.push(`Awan orografik/konvektif kedua (${g}) tidak muat di formulir.`);
      else [c.oroC, c.da, c.ec] = g.slice(2);
    } else if (g.startsWith('58')) c.p24 = g.slice(2);
    else if (g.startsWith('59')) c.p24 = `5${g.slice(3)}`;
    else if (g[0] === '5') { c.eee = v.slice(0, 3); c.ie = v[3]; }
    else if (g[0] === '6') rain3 = v;
    else if (g[0] === '7') c.r24 = v;
    else if (g.startsWith('80')) {
      if (c.topC) notes.push(`Puncak awan kedua (${g}) tidak muat di formulir.`);
      else { c.top0 = '0'; c.topC = g[2]; c.topH = g.slice(3); }
    } else if (g[0] === '8') {
      layers += 1;
      if (layers > 2) notes.push(`Lapisan awan ke-${layers} (${g}) tidak muat di formulir.`);
      else { c[`ns${layers}`] = g[1]; c[`c${layers}`] = g[2]; c[`hs${layers}`] = g.slice(3); }
    } else if (g.startsWith('960')) c.ww2 = g.slice(3);
    else notes.push(`Kelompok ${g} di seksi 3 tidak dipakai di ME45.`);
  }
  const rain = rain1 || rain3;
  if (rain) { c.rrr = rain.slice(0, 3); c.tr = rain[3]; }

  // Pengenal iR dan iX harus cocok dengan kelompok yang benar-benar ada.
  const rainCode = rain1 ? (rain3 ? '0' : '1') : rain3 ? '2' : null;
  if (rainCode ? c.ir !== rainCode : !['3', '4', '/'].includes(c.ir)) notes.push(`iR = ${c.ir} tidak cocok dengan kelompok hujan (6RRRtR) di sandi.`);
  if (['1', '4'].includes(c.ix) !== Boolean(c.ww)) notes.push(`iX = ${c.ix} tidak cocok dengan ${c.ww ? 'adanya' : 'tidak adanya'} kelompok cuaca (7wwW1W2).`);
  return { cells: c, notes, day, hour, wmo };
}

/** SnTTT → TTT; suhu di bawah nol tidak wajar di NTT, jadi ditandai. */
function signed(v, notes, g) {
  if (v[0] === '1') notes.push(`Kelompok ${g} berarti suhu di bawah 0°C.`);
  return v.slice(1);
}

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const vapour = (t) => Math.exp((17.62 * t) / (243.12 + t));

/** Satu data webhook → isian baris (tanpa tanggal/jam). */
function buildCells(rec) {
  const d = decodeSynop(rec.encoded_synop);
  if (!d) return null;
  const { cells, notes } = d;
  const rh = num(rec.rh);
  const tw = num(rec.wetbulb);
  const land = num(rec.landcond);
  if (rh !== null) cells.uu = pad2(Math.round(rh)); else notes.push('Kelembapan (UU) tidak ada di data.');
  if (tw !== null) cells.tw = String(Math.round(tw * 10)).padStart(3, '0'); else notes.push('Suhu bola basah (Tw) tidak ada di data.');
  if (land !== null) cells.e = String(land); else notes.push('Keadaan tanah (E) tidak ada di data.');

  const t = /^\d{3}$/.test(cells.t) ? Number(cells.t) / 10 : null;
  const td = /^\d{3}$/.test(cells.td) ? Number(cells.td) / 10 : null;
  if (t !== null && td !== null) {
    if (td > t) notes.push(`Titik embun ${td.toFixed(1)} lebih tinggi dari suhu ${t.toFixed(1)}.`);
    const calc = Math.round((100 * vapour(td)) / vapour(t));
    if (rh !== null && Math.abs(calc - rh) > 3) notes.push(`UU ${rh}% tidak sesuai dengan suhu dan titik embun (seharusnya sekitar ${calc}%).`);
    if (tw !== null && (tw > t || tw < td)) notes.push(`Suhu bola basah ${tw.toFixed(1)} di luar rentang titik embun ${td.toFixed(1)} dan suhu ${t.toFixed(1)}.`);
  }
  return d;
}

/**
 * Data webhook → baris ME.45 satu hari.
 * @param {Array} records [{ datetime, wetbulb, rh, landcond, encoded_synop }]
 * @param {{ date: string, from: number, to: number, now: number }} opt date YYYY-MM-DD (UTC), jam 0–23
 * @returns {{ rows: Array<{ gmt, status: 'ok'|'missing'|'pending', cells, notes, sandi }>, otherDates: string[] }}
 */
function buildMe45(records, { date, from, to, now }) {
  const byHour = new Map();
  const otherDates = new Set();
  for (const rec of Array.isArray(records) ? records : []) {
    const ms = Date.parse(rec?.datetime);
    if (Number.isNaN(ms)) continue;
    const iso = new Date(ms).toISOString();
    if (iso.slice(0, 10) !== date) { otherDates.add(iso.slice(0, 10)); continue; }
    const hour = Number(iso.slice(11, 13));
    byHour.set(hour, [...(byHour.get(hour) || []), rec]);
  }
  const [y, mo, d] = date.split('-');
  const rows = [];
  for (let hour = from; hour <= to; hour += 1) {
    const gmt = pad2(hour);
    const base = { year: y, month: String(Number(mo)), day: d, gmt };
    const list = byHour.get(hour) || [];
    // Beberapa data pada jam yang sama (mis. koreksi): yang terakhir dipakai.
    const rec = list[list.length - 1];
    const decoded = rec && buildCells(rec);
    if (decoded) {
      const notes = [...decoded.notes];
      if (list.length > 1) notes.unshift(`Ada ${list.length} data untuk jam ini, yang terakhir dipakai.`);
      if (decoded.day !== d || decoded.hour !== gmt) notes.unshift(`Tanggal/jam di sandi (${decoded.day} jam ${decoded.hour}) berbeda dengan waktu data.`);
      rows.push({ gmt, status: 'ok', cells: { ...base, ...decoded.cells }, notes, sandi: String(rec.encoded_synop).trim() });
    } else {
      const due = Date.parse(`${date}T${gmt}:10:00Z`) <= now;
      rows.push({ gmt, status: rec || due ? 'missing' : 'pending', cells: base, notes: rec ? ['Isi data bukan sandi SYNOP yang bisa dibaca.'] : [], sandi: rec ? String(rec.encoded_synop ?? '').trim() : '' });
    }
  }
  return { rows, otherDates: [...otherDates].sort() };
}

module.exports = { COLUMNS, EXTRA_COLUMNS, decodeSynop, buildMe45 };
