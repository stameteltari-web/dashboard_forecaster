import { useEffect, useSyncExternalStore } from 'react';
import api from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { useDataChange } from '@/hooks/useRealtime';

// Pengajuan tukar dinas milik akun ini, dipakai bersama oleh sidebar, menu profil, dan halaman Profil.
const STALE_MS = 60000;
const EMPTY = { userId: null, items: [], loading: true, error: '' };
const listeners = new Set();
let state = EMPTY;
let loadedAt = 0;
let pending = null;

function set(next) {
  state = next;
  listeners.forEach((fn) => fn());
}

/** Admin menerima semua pengajuan dari server, jadi disaring ke yang melibatkan akun ini. */
export function reloadSwaps(userId) {
  if (pending?.userId === userId) return pending.promise;
  if (state.userId !== userId) set({ ...EMPTY, userId });
  const promise = api.getShiftSwaps()
    .then((rows) => {
      if (state.userId !== userId) return;
      loadedAt = Date.now();
      set({ userId, items: rows.filter((r) => r.requester_id === userId || r.target_id === userId), loading: false, error: '' });
    })
    .catch((err) => { if (state.userId === userId) set({ ...state, loading: false, error: err.message || 'Gagal memuat tukar dinas.' }); })
    .finally(() => { if (pending?.promise === promise) pending = null; });
  pending = { userId, promise };
  return promise;
}

const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

/** { items, loading, error } */
export function useMySwaps() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const current = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    if (userId && (state.userId !== userId || Date.now() - loadedAt > STALE_MS)) reloadSwaps(userId);
  }, [userId]);
  useDataChange(['jadwal'], () => { if (userId) reloadSwaps(userId); }, { includeOwn: true });
  return current.userId === userId ? current : EMPTY;
}

/** Jumlah permintaan rekan yang menunggu jawaban akun ini. */
export function useSwapInbox() {
  const { user } = useAuth();
  const { items } = useMySwaps();
  return items.filter((s) => s.target_id === user?.id && s.status === 'PENDING_PEER').length;
}
