/**
 * Pembaca teks MET REPORT / SPECIAL REPORT yang dikirim petugas (format WhatsApp) menjadi isian dokumen.
 * Toleran terhadap spasi/tab, huruf kecil, tanda * dari WhatsApp, dan baris yang terpotong.
 */

const LABELS = [
  ['tanggal', 'DATE|TANGGAL|TGL'],
  ['jam', 'TIME|JAM'],
  ['wind', 'WIND|ANGIN'],
  ['vis', 'VISIBILITY|VIS'],
  ['rvr', 'RVR'],
  ['weather', 'PRESENT WEATHER|WEATHER|WX|CUACA'],
  ['cloud', 'CLOUD|CLD|AWAN'],
  ['temp', 'TT\\s*/\\s*TD|T\\s*/\\s*TD|T\\s*/\\s*DP|SUHU'],
  ['qnh', 'QNH'],
  ['qfe', 'QFE'],
  ['suppl', 'SUPPLEMENTARY INFORMATION|SUPP\\.? INFO|RMK|REMARKS?'],
  ['trend', 'TREND(?: FORECAST)?'],
].map(([key, src]) => [key, new RegExp(`^(?:${src})\\s*[:=]\\s*(.*)$`)]);
const HEAD_RE = /\b(MET\s*REPORT|SPECIAL(?:\s*REPORT)?)\b(.*)$/;
const HPA_TO_INHG = 0.0295299831;

export const EMPTY_REPORT = {
  jenis: 'MET REPORT', cor: false, icao: '', tanggal: '', jam: '',
  wind: '', windMax: '', windMin: '', windVar: '', vis: '', rvr: '', weather: '', cloud: '',
  t: '', dp: '', qnh: '', qnhInch: '', qfe: '', qfeInch: '', suppl: '', trend: '', issue: '',
};

/** TIME OF ISSUE bawaan: 1 menit setelah jam pengamatan (contoh dokumen petugas). */
function nextMinute(jam) {
  const [h, m] = jam.split('.').map(Number);
  if (!jam || h > 23 || m > 59) return jam;
  const t = (h * 60 + m + 1) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}.${String(t % 60).padStart(2, '0')}`;
}

const squeeze = (s) => s.replace(/\s+/g, ' ').trim();
const num = (s) => (/^\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : null);

function parsePressure(value) {
  const v = value.replace(/HPA|MB|INCH|INHG|IN\b|\*/g, ' ');
  const [hpa = '', inch = ''] = v.split('/').map((x) => x.trim().replace(',', '.'));
  return [hpa, inch];
}

/** "320/18 KT MAX 32 MNM 10 VRB BTN 280/ AND 350/" → bagian-bagiannya. rest = yang tidak dikenali. */
function parseWind(value) {
  let rest = value;
  const take = (re) => {
    const m = rest.match(re);
    if (!m) return '';
    rest = squeeze(rest.replace(m[0], ' '));
    return squeeze(m[1]);
  };
  const windVar = take(/\bVRB\s+BTN\s+(\d{3}\/?\s*(?:AND|-|DAN)\s*\d{3}\/?)/);
  const windMax = take(/\bMAX\s*(\d{1,3})(?:\s*KT)?\b/);
  const windMin = take(/\b(?:MIN|MNM)\s*(\d{1,3})(?:\s*KT)?\b/);
  const wind = take(/^((?:\d{3}|VRB)\s*\/\s*(?:ABV\s*)?\d{1,3}|CALM)(?:\s*KT)?(?=\s|$)/).replace(/\s*\/\s*/, '/');
  return { wind, windMax, windMin, windVar, rest };
}

/** @returns {{ fields: object|null, notes: string[] }} */
export function parseMetReport(raw) {
  const lines = String(raw || '').toUpperCase().replace(/[*_`\u200e\u200f\u202a-\u202e]/g, '').replace(/\u00a0/g, ' ').split(/\r?\n/).map(squeeze).filter(Boolean);
  if (!lines.length) return { fields: null, notes: [] };
  const got = {};
  const notes = [];
  let head = null; let last = null; let extraReport = false;
  for (const line of lines) {
    if (/^[=\-_~]{3,}$/.test(line)) { last = null; continue; }
    const hit = LABELS.map(([key, re]) => [key, line.match(re)]).find(([, m]) => m);
    if (hit) {
      const [key, m] = hit;
      if (got[key] === undefined) { got[key] = m[1]; last = key; }
      continue;
    }
    const h = line.match(HEAD_RE);
    if (h) {
      if (head) { extraReport = true; break; }
      head = h; last = null;
      continue;
    }
    if (last) got[last] = squeeze(`${got[last]} ${line}`); // baris lanjutan
  }
  if (!head && Object.keys(got).length < 3) {
    return { fields: null, notes: ['Teks belum terbaca. Tempel laporan lengkap mulai dari "MET REPORT WATT (EL TARI)".'] };
  }

  const f = { ...EMPTY_REPORT };
  if (head) {
    f.jenis = head[1].startsWith('SPECIAL') ? 'SPECIAL REPORT' : 'MET REPORT';
    const tail = head[2].replace(/\(.*?\)/g, ' ');
    f.cor = /\bCOR\b/.test(tail);
    f.icao = (tail.match(/\b(W[A-Z]{3})\b/) || [])[1] || '';
  }
  const d = (got.tanggal || '').match(/(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4}|\d{2})\b/);
  f.tanggal = d ? `${d[1].padStart(2, '0')}/${d[2].padStart(2, '0')}/${d[3].length === 2 ? `20${d[3]}` : d[3]}` : '';
  const t = (got.jam || '').match(/(\d{1,2})\s*[.:]?\s*(\d{2})/);
  f.jam = t ? `${t[1].padStart(2, '0')}.${t[2]}` : '';
  f.issue = nextMinute(f.jam);

  const w = parseWind(got.wind || '');
  if (w.wind) Object.assign(f, { wind: w.wind, windMax: w.windMax, windMin: w.windMin, windVar: w.windVar });
  if (w.rest) notes.push(`Bagian angin yang tidak terbaca: ${w.rest}. Isi manual.`);

  for (const key of ['vis', 'rvr', 'weather', 'cloud', 'suppl', 'trend']) f[key] = got[key] === '-' ? '' : got[key] || '';
  const tt = (got.temp || '').match(/([M-]?\d{1,2})\s*\/\s*([M-]?\d{1,2})/);
  if (tt) [, f.t, f.dp] = tt;
  [f.qnh, f.qnhInch] = parsePressure(got.qnh || '');
  [f.qfe, f.qfeInch] = parsePressure(got.qfe || '');
  if (extraReport) notes.push('Ada lebih dari satu laporan pada teks; hanya yang pertama dipakai.');
  return { fields: f, notes };
}

/** Pemeriksaan isian dokumen: kolom kosong dan angka yang tidak cocok. */
export function checkReport(f) {
  const out = [];
  const required = [['icao', 'lokasi (ICAO)'], ['tanggal', 'tanggal'], ['jam', 'jam'], ['wind', 'angin'], ['vis', 'jarak pandang'], ['weather', 'cuaca'], ['cloud', 'awan'], ['t', 'suhu'], ['dp', 'titik embun'], ['qnh', 'QNH'], ['qfe', 'QFE'], ['trend', 'TREND']];
  const empty = required.filter(([k]) => !String(f[k] || '').trim()).map(([, label]) => label);
  if (empty.length) out.push(`Belum terisi: ${empty.join(', ')}.`);
  if (f.tanggal) {
    const m = f.tanggal.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const dt = m && new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
    if (!dt || dt.getUTCDate() !== +m[1] || dt.getUTCMonth() !== +m[2] - 1) out.push('Tanggal tidak valid; tulis DD/MM/YYYY.');
  }
  if (f.jam && !/^([01]\d|2[0-3])\.[0-5]\d$/.test(f.jam)) out.push('Jam tidak valid; tulis HH.MM (UTC).');
  for (const [k, ki, label] of [['qnh', 'qnhInch', 'QNH'], ['qfe', 'qfeInch', 'QFE']]) {
    const hpa = num(f[k]); const inch = num(f[ki]);
    if (f[k] && hpa == null) out.push(`${label} hPa harus angka.`);
    // hPa dibulatkan ke bawah, jadi inHg yang benar berada antara hPa dan hPa + 1.
    else if (hpa != null && inch != null && (inch < hpa * HPA_TO_INHG - 0.02 || inch > (hpa + 1) * HPA_TO_INHG + 0.02)) {
      out.push(`${label} ${f[k]} hPa tidak cocok dengan ${f[ki]} inHg (seharusnya sekitar ${(hpa * HPA_TO_INHG).toFixed(2)}).`);
    }
  }
  if (num(f.qnh) != null && num(f.qfe) != null && num(f.qfe) > num(f.qnh)) out.push('QFE lebih besar dari QNH.');
  const temp = (s) => (/^[M-]?\d+$/.test(s) ? Number(s.replace('M', '-')) : null);
  if (temp(f.t) != null && temp(f.dp) != null && temp(f.dp) > temp(f.t)) out.push('Titik embun lebih tinggi dari suhu.');
  return out;
}
