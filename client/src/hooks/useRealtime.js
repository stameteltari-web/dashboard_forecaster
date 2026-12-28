import { useEffect, useRef, useSyncExternalStore } from 'react';
import { CLIENT_ID } from '@/utils/clientId';
import { getRealtimeState, startRealtime, subscribeChanges, subscribeRealtimeState } from '@/utils/realtime';

/** Dipasang sekali di App: menyambung selama pengguna login. */
export function useRealtimeConnection(userId) {
  useEffect(() => (userId ? startRealtime() : undefined), [userId]);
}

/** { presence: [{ cid, name, form, kunci, label, since }], online } */
export function useRealtimeState() {
  return useSyncExternalStore(subscribeRealtimeState, getRealtimeState);
}

/**
 * Jalankan handler saat data bertopik tertentu berubah. Perubahan beruntun digabung (jeda 800 ms)
 * supaya satu simpan tidak memicu beberapa kali muat ulang. Berlaku juga setelah koneksi tersambung lagi.
 * Perubahan dari tab ini sendiri dilewati kecuali includeOwn (halaman sudah memuat ulang sendiri).
 */
export function useDataChange(topics, handler, { includeOwn = false } = {}) {
  const ref = useRef(handler);
  useEffect(() => { ref.current = handler; });
  const key = topics.join(',');
  useEffect(() => {
    const wanted = key.split(',');
    let timer = null;
    const off = subscribeChanges((c) => {
      if (!includeOwn && c.cid === CLIENT_ID) return;
      if (timer || (c.topic !== 'resync' && !wanted.includes(c.topic))) return;
      timer = setTimeout(() => { timer = null; ref.current(); }, 800);
    });
    return () => { off(); clearTimeout(timer); };
  }, [key, includeOwn]);
}
