/** Pesan ke userscript di dalam iframe BMKGSatu (server/userscripts/bmkgsatu.user.js) dan ringkasan isi template. */
import { BMKGSATU_URL } from './bmkgsatuFrames';

const APP = 'portal-bmkgsatu';
let seq = 0;

/** Kirim perintah ke submenu yang sedang tampil. null = tidak ada jawaban (skrip belum terpasang atau bingkai belum siap). */
export function askFrame(aksi, data, timeout = 1500) {
  const target = document.querySelector('iframe[data-bmkgsatu-aktif]')?.contentWindow;
  if (!target) return Promise.resolve(null);
  seq += 1;
  const id = `${Date.now()}-${seq}`;
  return new Promise((resolve) => {
    let timer = null;
    const done = (result) => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      resolve(result);
    };
    function onMessage(e) {
      if (e.origin === BMKGSATU_URL && e.source === target && e.data?.app === APP && e.data.balasan === id) done(e.data);
    }
    timer = setTimeout(() => done(null), timeout);
    window.addEventListener('message', onMessage);
    target.postMessage({ app: APP, id, aksi, data }, BMKGSATU_URL);
  });
}

export const PARTS = [
  { id: 'cuaca', label: 'Cuaca (ww, W1, W2)' },
  { id: 'langit', label: 'Tutupan langit (N)' },
  { id: 'rendah', label: 'Awan rendah' },
  { id: 'menengah', label: 'Awan menengah' },
  { id: 'tinggi', label: 'Awan tinggi' },
  { id: 'tanah', label: 'Keadaan tanah' },
];
export const PART_LABEL = Object.fromEntries(PARTS.map((p) => [p.id, p.label]));

const GENUS = ['Ci', 'Cc', 'Cs', 'Ac', 'As', 'Ns', 'Sc', 'St', 'Cu', 'Cb'];
const TANAH = ['kering', 'lembab', 'basah', 'tergenang'];
const filled = (v) => v !== null && v !== undefined && v !== '';

function cloudText(code, part) {
  const main = { CL: part.CL, CM: part.CM, CH: part.CH }[code];
  if (!filled(main)) return '';
  const layers = [0, 1, 2]
    .filter((i) => filled(part.jenis?.[i]) && part.jenis[i] !== '/')
    .map((i) => [
      GENUS[part.jenis[i]] || part.jenis[i],
      filled(part.jumlah?.[i]) && `${part.jumlah[i]}/8`,
      filled(part.tinggi_dasar?.[i]) && `${part.tinggi_dasar[i]} m`,
    ].filter(Boolean).join(' '));
  return [`${code} ${main}`, ...layers].join(', ');
}

/** Ringkasan satu bagian, '' bila kosong. */
export function partText(id, part) {
  if (!part) return '';
  if (id === 'cuaca') {
    return [['ww', part.present_weather_ww], ['W1', part.past_weather_w1], ['W2', part.past_weather_w2]]
      .filter(([, v]) => filled(v)).map(([k, v]) => `${k} ${k === 'ww' ? String(v).padStart(2, '0') : v}`).join(' ');
  }
  if (id === 'langit') return filled(part.cloud_cover_oktas_m) ? `N ${part.cloud_cover_oktas_m}` : '';
  if (id === 'tanah') return filled(part.land_cond) ? `Tanah ${TANAH[part.land_cond] || part.land_cond}` : '';
  return cloudText({ rendah: 'CL', menengah: 'CM', tinggi: 'CH' }[id], part);
}

export const summarize = (data) => PARTS.map((p) => partText(p.id, data[p.id])).filter(Boolean).join(' · ');

/** Template bersama hanya berisi jenis awan; jumlah, tinggi, dan arahnya diisi petugas. */
export const needsObservation = (data) => ['rendah', 'menengah', 'tinggi'].some((id) => {
  const part = data[id];
  return [0, 1, 2].some((i) => /^\d$/.test(part?.jenis?.[i] ?? '') && (!filled(part.jumlah?.[i]) || !filled(part.tinggi_dasar?.[i])));
});

const LEVELS = [['rendah', 'CL'], ['menengah', 'CM'], ['tinggi', 'CH']];

/** Template bersama dikelompokkan per CL/CM/CH; yang berisi bagian lain atau lebih dari satu masuk Lainnya. */
export function groupByLevel(items) {
  const only = (item, part) => Object.keys(item.data).length === 1 && Boolean(item.data[part]);
  const rank = (value) => (/^\d$/.test(value) ? Number(value) : 10); // '/' paling akhir
  const groups = LEVELS.map(([part, code]) => ({
    label: code,
    items: items.filter((t) => only(t, part))
      .sort((a, b) => rank(a.data[part][code]) - rank(b.data[part][code]) || a.name.length - b.name.length),
  }));
  groups.push({ label: 'Lainnya', items: items.filter((t) => !LEVELS.some(([part]) => only(t, part))) });
  return groups.filter((g) => g.items.length);
}

/** Isian yang perlu dikembalikan saat Urungkan: mengubah tutupan langit dapat mengosongkan semua awan. */
export function undoData(before, applied) {
  const ids = new Set(Object.keys(applied));
  if (ids.has('langit')) ['rendah', 'menengah', 'tinggi'].forEach((id) => ids.add(id));
  return Object.fromEntries([...ids].map((id) => [id, before[id]]));
}
