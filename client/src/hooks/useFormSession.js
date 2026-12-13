import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { FORM_SESSION_PREFIX as PREFIX, clearAllFormSessions } from '../utils/formSessionStorage';

/**
 * useFormSession — simpan draf form produk di localStorage agar sesi berlanjut
 * saat pindah menu, refresh, atau membuka browser lagi (maks. 24 jam).
 *
 * Draf ini HANYA di browser; tidak menggantikan Simpan/Auto-save ke server.
 * Key: formSession:v1:<userId>:<formId> → { savedAt, data }
 *
 * @param {Object}   cfg
 * @param {string}   cfg.formId       ID form (harian, mingguan, bandara, aerodrome, flight-doc)
 * @param {Object}   cfg.snapshot     Data yang disimpan (harus bisa di-JSON-kan; jangan sertakan base64 besar)
 * @param {Function} cfg.onRestore    Dipanggil sekali saat mount bila ada draf valid: onRestore(data)
 * @param {boolean}  cfg.enabled      Simpan hanya bila true (mis. form tidak terkunci)
 * @param {Function} [cfg.shouldRestore] (data) => boolean, mis. tolak bila ada navigasi autoStart tanggal lain
 * @param {number}   [cfg.ttlMs]      Masa berlaku draf (default 24 jam)
 * @returns {{ restoredAt: Date|null, clearSession: Function }}
 */
const DEFAULT_TTL = 24 * 60 * 60 * 1000;
const warned = new Set();

export { clearAllFormSessions };

export function useFormSession({ formId, snapshot, onRestore, enabled, shouldRestore, ttlMs = DEFAULT_TTL }) {
  const { user } = useAuth() || {};
  const userId = user?.id ?? user?.username ?? null;
  const key = userId != null ? `${PREFIX}${userId}:${formId}` : null;

  const [restoredAt, setRestoredAt] = useState(null);
  const readyRef = useRef(false);
  const onRestoreRef = useRef(onRestore);
  const shouldRestoreRef = useRef(shouldRestore);
  const latestRef = useRef({ snapshot, enabled });
  useEffect(() => {
    onRestoreRef.current = onRestore;
    shouldRestoreRef.current = shouldRestore;
    latestRef.current = { snapshot, enabled };
  });

  const write = useCallback(() => {
    if (!key || !readyRef.current) return;
    const { snapshot: snap, enabled: on } = latestRef.current;
    if (!on) return;
    try {
      localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data: snap }));
    } catch (err) {
      if (!warned.has(key)) {
        warned.add(key);
        console.warn(`[FormSession] Draf ${formId} tidak dapat disimpan di browser:`, err?.message || err);
      }
    }
  }, [key, formId]);

  // Pulihkan sekali saat user diketahui.
  useEffect(() => {
    if (!key || readyRef.current) return;
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        const fresh = parsed && Number.isFinite(parsed.savedAt) && Date.now() - parsed.savedAt < ttlMs;
        if (!fresh) {
          localStorage.removeItem(key);
        } else if (!shouldRestoreRef.current || shouldRestoreRef.current(parsed.data)) {
          onRestoreRef.current?.(parsed.data);
          setRestoredAt(new Date(parsed.savedAt));
        }
      }
    } catch {
      try { localStorage.removeItem(key); } catch { /* abaikan */ }
    }
    readyRef.current = true;
  }, [key, ttlMs]);

  // Simpan (debounce 500 ms) setiap snapshot berubah.
  const serialized = JSON.stringify(snapshot ?? null);
  useEffect(() => {
    if (!enabled || !readyRef.current) return undefined;
    const t = setTimeout(write, 500);
    return () => clearTimeout(t);
  }, [serialized, enabled, write]);

  // Simpan segera saat halaman ditinggalkan (pindah menu / tutup tab).
  useEffect(() => {
    window.addEventListener('pagehide', write);
    return () => {
      window.removeEventListener('pagehide', write);
      write();
    };
  }, [write]);

  const clearSession = useCallback(() => {
    if (key) {
      try { localStorage.removeItem(key); } catch { /* abaikan */ }
    }
    setRestoredAt(null);
  }, [key]);

  return { restoredAt, clearSession };
}
