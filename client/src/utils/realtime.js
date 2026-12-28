import api from '@/api/client';
import { CLIENT_ID } from '@/utils/clientId';

/**
 * Pembaruan langsung dari server (Server-Sent Events). Satu koneksi per tab, dan diputus saat tab
 * tersembunyi > 1 menit karena browser hanya mengizinkan ±6 koneksi per alamat.
 * Setelah tersambung lagi, perubahan yang terlewat diputar ulang dan pendengar diberi tahu ('resync').
 */
const HIDDEN_CLOSE_MS = 60000;

let source = null;
let running = false;
let opened = false; // pernah tersambung
let retry = 0;
let retryTimer = null;
let hiddenTimer = null;
let state = { presence: [], online: false };
const stateListeners = new Set();
const changeListeners = new Set();
const seen = new Set();

function setState(patch) {
  state = { ...state, ...patch };
  stateListeners.forEach((fn) => fn());
}

function emit(change) {
  if (change.id) {
    if (seen.has(change.id)) return;
    seen.add(change.id);
  }
  changeListeners.forEach((fn) => fn(change));
}

function close() {
  clearTimeout(retryTimer);
  source?.close();
  source = null;
  if (state.online) setState({ online: false });
}

function connect() {
  clearTimeout(retryTimer);
  if (!running || source || document.hidden) return;
  const es = new EventSource(`/api/realtime/stream?cid=${CLIENT_ID}`);
  source = es;
  es.addEventListener('hello', (e) => {
    const { presence, recent } = JSON.parse(e.data);
    retry = 0;
    setState({ presence, online: true });
    if (opened) {
      recent.forEach(emit);
      emit({ topic: 'resync' });
    } else {
      recent.forEach((c) => seen.add(c.id));
      opened = true;
    }
  });
  es.addEventListener('presence', (e) => setState({ presence: JSON.parse(e.data) }));
  es.addEventListener('change', (e) => emit(JSON.parse(e.data)));
  es.onerror = () => {
    if (source !== es) return;
    if (state.online) setState({ online: false });
    // Server mati/502 menutup EventSource untuk seterusnya, jadi disambung ulang sendiri dengan jeda.
    if (es.readyState !== EventSource.CLOSED) return;
    source = null;
    retryTimer = setTimeout(connect, Math.min(60000, 3000 * 2 ** retry));
    retry += 1;
  };
}

function onVisibility() {
  clearTimeout(hiddenTimer);
  if (document.hidden) hiddenTimer = setTimeout(close, HIDDEN_CLOSE_MS);
  else { retry = 0; connect(); }
}

export function startRealtime() {
  running = true;
  opened = false;
  document.addEventListener('visibilitychange', onVisibility);
  connect();
  return () => {
    running = false;
    document.removeEventListener('visibilitychange', onVisibility);
    clearTimeout(hiddenTimer);
    close();
    setState({ presence: [] });
  };
}

export const getRealtimeState = () => state;
export function subscribeRealtimeState(fn) {
  stateListeners.add(fn);
  return () => stateListeners.delete(fn);
}
export function subscribeChanges(fn) {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

/** target: { form, kunci, label } atau null bila selesai. Kegagalan diabaikan: hanya peringatan, bukan kunci. */
export function announceEditing(target) {
  return api.setEditing({ cid: CLIENT_ID, ...(target || { form: null }) }).catch(() => {});
}
