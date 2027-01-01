/**
 * Data SYNOP per tanggal dari n8n untuk GenME45, disimpan di memori dan dipakai bersama semua pengguna.
 * Papan Observer hanya membaca simpanannya (peekDay), tanpa memanggil n8n.
 */
const axios = require('axios');
const { buildMe45, decodeSynop } = require('../utils/me45');

const WEBHOOK_URL = process.env.N8N_SYNOP_WEBHOOK_URL || 'https://n8n.projecteltari.shop/webhook/get-synop';
const MIN_GAP = 30000; // permintaan sama dalam jeda ini memakai hasil terakhir
const MAX_DAYS = 20;
const days = new Map(); // tanggal → { hours: Map(jam → data[]), otherDates, at, tried, queue }

async function fetchRecords({ date, from, to }) {
  const hh = (h) => String(h).padStart(2, '0');
  let data;
  try {
    ({ data } = await axios.post(WEBHOOK_URL, { start: `${date}T${hh(from)}:00:00Z`, end: `${date}T${hh(to)}:59:59Z` }, { timeout: 60000, maxContentLength: 1000000 }));
  } catch (err) {
    console.error('[me45]', err.message);
    const why = err.response ? `n8n membalas HTTP ${err.response.status}` : err.code === 'ECONNABORTED' ? 'n8n tidak membalas dalam 60 detik' : 'n8n tidak terjangkau';
    throw Object.assign(new Error(`Gagal mengambil data synop: ${why}.`), { upstream: true });
  }
  if (Array.isArray(data)) return data;
  return data?.encoded_synop ? [data] : [];
}

const hourStart = (date, h) => Date.parse(`${date}T${String(h).padStart(2, '0')}:00:00Z`);
const isReadable = (list) => Boolean(list?.length && decodeSynop(list[list.length - 1]?.encoded_synop));

/** Jam pertama yang sudah lewat tetapi belum ada datanya; null bila tidak ada yang perlu diambil. */
function firstEmptyHour(entry, { date, from, to }, now) {
  for (let h = from; h <= to && hourStart(date, h) <= now; h += 1) if (!isReadable(entry.hours.get(h))) return h;
  return null;
}

function mergeRecords(entry, date, records) {
  const fresh = new Map();
  const otherDates = new Set();
  for (const rec of records) {
    const ms = Date.parse(rec?.datetime);
    if (Number.isNaN(ms)) continue;
    const iso = new Date(ms).toISOString();
    if (iso.slice(0, 10) !== date) { otherDates.add(iso.slice(0, 10)); continue; }
    const h = Number(iso.slice(11, 13));
    fresh.set(h, [...(fresh.get(h) || []), rec]);
  }
  const added = [];
  for (const [h, list] of fresh) {
    if (!isReadable(entry.hours.get(h))) { if (isReadable(list)) added.push(h); } else if (!isReadable(list)) continue; // data rusak tidak menimpa yang baik
    entry.hours.set(h, list);
  }
  entry.otherDates = [...otherDates].sort();
  return added.sort((a, b) => a - b);
}

/**
 * Data satu tanggal disimpan per jam di memori, dipakai bersama semua pengguna. n8n hanya diminta mulai dari
 * jam pertama yang kosong; refresh = ambil ulang seluruh rentang (mis. ada koreksi sandi).
 * @returns {{ entry, fetchedFrom: number|null, added: number[], warning?: string }}
 */
async function updateDay(range, refresh) {
  const { date, to } = range;
  let entry = days.get(date);
  if (!entry) {
    entry = { hours: new Map(), otherDates: [], at: 0, tried: null, queue: Promise.resolve() };
    days.set(date, entry);
    if (days.size > MAX_DAYS) days.delete(days.keys().next().value);
  }
  const run = entry.queue.then(async () => {
    const now = Date.now();
    const start = refresh ? range.from : firstEmptyHour(entry, range, now);
    const t = entry.tried;
    if (start === null || (t && now - t.at < MIN_GAP && t.from <= start && t.to >= to)) return { entry, fetchedFrom: null, added: [] };
    try {
      const added = mergeRecords(entry, date, await fetchRecords({ date, from: start, to }));
      entry.at = Date.now();
      entry.tried = { at: entry.at, from: start, to };
      return { entry, fetchedFrom: start, added };
    } catch (err) {
      // n8n gagal: yang sudah tersimpan tetap ditampilkan.
      if (err.upstream && entry.hours.size) return { entry, fetchedFrom: null, added: [], warning: `${err.message} Yang tampil adalah data yang sudah tersimpan.` };
      throw err;
    }
  });
  entry.queue = run.catch(() => {});
  return run;
}

const rowsOf = (entry, range) => buildMe45([...entry.hours.values()].flat(), { ...range, now: Date.now() }).rows;


/** Keadaan simpanan satu tanggal tanpa memanggil n8n: { at, hours: jam yang terbaca[] } atau null bila belum pernah diambil. */
function peekDay(date) {
  const entry = days.get(date);
  if (!entry?.at) return null;
  return { at: entry.at, hours: [...entry.hours].filter(([, list]) => isReadable(list)).map(([h]) => h) };
}

/** Data tanggal itu bila sudah tersimpan; null bila belum. */
const storedDay = (date) => (days.get(date)?.hours.size ? days.get(date) : null);

module.exports = { updateDay, rowsOf, peekDay, storedDay };
