import { useSyncExternalStore } from 'react';

// Ukuran huruf dan mode gelap, dipakai bersama oleh menu profil dan halaman Profil.
const DEFAULT_SIZE = 15;
const MIN_SIZE = 12;
const MAX_SIZE = 20;
const listeners = new Set();
let state = null;

function apply() {
  document.documentElement.style.setProperty('--base-font-size', `${state.fontSize}px`);
  document.documentElement.classList.toggle('dark', state.dark);
}

function getState() {
  if (!state) {
    state = {
      fontSize: parseInt(localStorage.getItem('global_font_size') || String(DEFAULT_SIZE), 10) || DEFAULT_SIZE,
      dark: localStorage.getItem('theme') === 'dark',
    };
    apply();
  }
  return state;
}

function update(patch) {
  state = { ...getState(), ...patch };
  localStorage.setItem('global_font_size', String(state.fontSize));
  localStorage.setItem('theme', state.dark ? 'dark' : 'light');
  apply();
  listeners.forEach((fn) => fn());
}

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const actions = {
  changeSize: (delta) => update({ fontSize: Math.min(Math.max(getState().fontSize + delta, MIN_SIZE), MAX_SIZE) }),
  resetSize: () => update({ fontSize: DEFAULT_SIZE }),
  toggleDark: () => update({ dark: !getState().dark }),
};

/** { fontSize, dark, changeSize(±n), resetSize(), toggleDark() } */
export function useDisplayPreferences() {
  return { ...useSyncExternalStore(subscribe, getState), ...actions };
}
