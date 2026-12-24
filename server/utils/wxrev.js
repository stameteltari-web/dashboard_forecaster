/** Pembaca teks WXREV dari webhook n8n: judul bertanggal, lalu satu baris per stasiun. */
const STATIONS = require('../config/wxrevStations');

const MONTHS = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
const MISSING_RE = /tidak ada|belum|^nil\b|^-+$/i;
const SANDI_RE = /^[\d/]{5}(\s+[\d/]{5})*\s*=$/;

/** Balasan n8n: { output } atau [{ output }] → teks; selain itu null. */
function extractOutput(body) {
  const item = Array.isArray(body) ? body[0] : body;
  return typeof item?.output === 'string' && item.output.trim() ? item.output : null;
}

function parseDate(title) {
  const m = title.match(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/i);
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
  return month < 0 ? null : `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/**
 * @param {string} text
 * @returns {{ title: string, date: string|null, text: string, items: Array<{ wmo, name, area, status, sandi }> }}
 *   status: ok | invalid (terkirim, bentuk kelompok tidak lazim) | missing (belum mengirim atau tidak tercantum)
 */
function parseWxrev(text) {
  const clean = String(text).replace(/\r\n?/g, '\n').trim();
  const lines = clean.split('\n').map((l) => l.trim()).filter(Boolean);
  const title = lines.find((l) => /^WXREV\b/i.test(l)) || '';
  const found = new Map();
  let last = null;
  for (const line of lines) {
    if (line === title) continue;
    const m = line.match(/^(\d{5})\b\s*(.*)$/);
    // Baris lanjutan (sandi terpotong ke baris berikutnya) disambung ke stasiun sebelumnya.
    if (last && !found.get(last).endsWith('=') && !MISSING_RE.test(found.get(last)) && found.get(last) && !(m && STATIONS.some((s) => s.wmo === m[1]))) {
      found.set(last, `${found.get(last)} ${line}`);
      continue;
    }
    if (!m) continue;
    last = m[1];
    found.set(last, m[2].trim());
  }
  const extra = [...found.keys()].filter((w) => !STATIONS.some((s) => s.wmo === w)).map((wmo) => ({ wmo, name: null, area: null }));
  const items = [...STATIONS, ...extra].map((s) => {
    const rest = found.get(s.wmo);
    if (!rest || rest === '=' || MISSING_RE.test(rest)) return { ...s, status: 'missing', sandi: null };
    return { ...s, status: SANDI_RE.test(rest) ? 'ok' : 'invalid', sandi: `${s.wmo} ${rest}` };
  });
  return { title, date: parseDate(title), text: clean, items };
}

const DAY = 86400000;
const WITA = 8 * 3600000;
const witaDay = (ms) => Math.floor((ms + WITA) / DAY);

/**
 * Status harian menurut tanggal WITA. WXREV = tinjauan 24 jam yang lalu, jadi yang ditunggu hari ini bertanggal kemarin.
 * complete: WXREV itu sudah masuk dari semua stasiun dengan bentuk sandi wajar → tidak perlu diambil lagi sampai resetAt.
 */
function dayStatus(data, now) {
  const today = witaDay(now);
  const old = Boolean(data.date) && Date.parse(`${data.date}T00:00:00Z`) / DAY < today - 1;
  return {
    old,
    complete: Boolean(data.date) && !old && data.items.every((s) => s.status === 'ok'),
    resetAt: new Date((today + 1) * DAY - WITA).toISOString(), // 00.00 WITA berikutnya
  };
}

module.exports = { extractOutput, parseWxrev, dayStatus };
