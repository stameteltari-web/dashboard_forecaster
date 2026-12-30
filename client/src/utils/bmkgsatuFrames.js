/**
 * Bingkai (iframe) BMKGSatu yang hidup di luar halaman, supaya pindah menu portal tidak memuat ulang BMKGSatu
 * dan isian yang belum dikirim di sana tidak hilang. Dirender BmkgSatuHost (App.jsx); halaman hanya memberi tahu letaknya.
 */
export const BMKGSATU_URL = 'https://bmkgsatu.bmkg.go.id';

/** Tab tetap (pilihan pengguna); halaman lain ditambah lewat Pintasan. path = alamat di BMKGSatu. */
export const BMKGSATU_MENU = [
  { path: '/meteorologi', label: 'Meteorologi' },
  { path: '/klimatologi', label: 'Klimatologi' },
  { path: '/gts_messages', label: 'GTS Messages' },
];

const PINS_KEY = 'bmkgsatu:pintasan';
const SIDEBAR_KEY = 'bmkgsatu:sidebar';

/**
 * Sidebar BMKGSatu (260 px) menempel hanya bila lebar bingkai >= 1200 px; di bawah itu BMKGSatu menyembunyikannya sendiri (tombol ☰).
 * Isi iframe tidak bisa diubah dari portal, jadi sidebar disembunyikan dengan menggeser bingkai ke kiri lalu memotongnya.
 */
export const SIDEBAR_WIDTH = 260;
export const SIDEBAR_MIN_FRAME = 1200;

/** Alamat yang ditempel pengguna → path BMKGSatu, atau null bila bukan alamat BMKGSatu. */
export function toBmkgSatuPath(text) {
  try {
    const url = new URL(String(text).trim(), BMKGSATU_URL);
    return url.origin === BMKGSATU_URL ? url.pathname + url.search + url.hash : null;
  } catch {
    return null;
  }
}

export function loadPins() {
  try {
    const list = JSON.parse(localStorage.getItem(PINS_KEY) || '[]');
    return Array.isArray(list) ? list.filter((p) => p?.label && toBmkgSatuPath(p.path) === p.path) : [];
  } catch {
    return [];
  }
}

export function savePins(pins) {
  try { localStorage.setItem(PINS_KEY, JSON.stringify(pins)); } catch { /* penyimpanan penuh atau diblokir */ }
}

function loadSidebar() {
  try { return localStorage.getItem(SIDEBAR_KEY) === 'true'; } catch { return false; }
}

let state = { frames: [], active: BMKGSATU_MENU[0].path, rect: null, sidebar: loadSidebar() };
const listeners = new Set();
const set = (patch) => { state = { ...state, ...patch }; listeners.forEach((fn) => fn()); };

export const getFrames = () => state;
export const subscribeFrames = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** Tampilkan submenu; bingkainya dibuat sekali lalu dipertahankan. */
export function openFrame(path) {
  const known = state.frames.some((f) => f.path === path);
  set({ active: path, frames: known ? state.frames : [...state.frames, { path, version: 0 }] });
}

export function closeFrame(path) {
  const frames = state.frames.filter((f) => f.path !== path);
  if (state.active !== path) return set({ frames });
  if (frames.length) return set({ frames, active: frames[frames.length - 1].path });
  return set({ frames: [{ path: BMKGSATU_MENU[0].path, version: 0 }], active: BMKGSATU_MENU[0].path });
}

/** Muat ulang submenu dari alamat awalnya. */
export const reloadFrame = (path) => set({
  frames: state.frames.map((f) => (f.path === path ? { ...f, version: f.version + 1 } : f)),
});

/** Muat ulang semua: dipakai setelah login, karena bingkai lain masih di halaman login. */
export const reloadAllFrames = () => set({ frames: state.frames.map((f) => ({ ...f, version: f.version + 1 })) });

export function toggleSidebar() {
  set({ sidebar: !state.sidebar });
  try { localStorage.setItem(SIDEBAR_KEY, String(state.sidebar)); } catch { /* penyimpanan diblokir */ }
}

export const placeFrames = (rect) => set({ rect });
export const resetFrames = () => set({ frames: [], active: BMKGSATU_MENU[0].path, rect: null });
