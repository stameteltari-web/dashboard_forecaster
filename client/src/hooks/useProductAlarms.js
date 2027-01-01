import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/api/client';
import { useAuth } from '@/context/AuthContext';
import { useDashboardMode } from '@/context/DashboardModeContext';
import { useDataChange } from '@/hooks/useRealtime';

const POLL_MS = 60000;
const TICK_MS = 5000;
const MUTE_KEY = 'alarmMute:v1'; // { <key alarm>: endAt }, hanya di browser ini

function readMuted() {
  try {
    const saved = JSON.parse(localStorage.getItem(MUTE_KEY)) || {};
    return Object.fromEntries(Object.entries(saved).filter(([, endAt]) => Date.parse(endAt) > Date.now() - 86400000));
  } catch {
    return {};
  }
}

/** Alarm produk yang sedang berbunyi: { ringing[], mute(items) }. */
export function useProductAlarms() {
  const { user: account } = useAuth();
  const { isObserver } = useDashboardMode();
  const user = isObserver ? null : account; // semua alarm milik produk forecaster: diam di dashboard Observer
  const [items, setItems] = useState([]);
  const [offset, setOffset] = useState(0); // selisih jam server dengan jam komputer
  const [now, setNow] = useState(() => Date.now());
  const [muted, setMuted] = useState(readMuted);

  const load = useCallback(async () => {
    try {
      const res = await api.getAlarms();
      setItems(res.items || []);
      setOffset(Date.parse(res.serverNow) - Date.now());
      setNow(Date.now());
      return true;
    } catch (err) {
      return err.status !== 401; // sesi habis: berhenti sampai login lagi
    }
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let timer = null;
    let active = true;
    const loop = async () => {
      const ok = await load();
      if (active && ok) timer = setTimeout(loop, POLL_MS);
    };
    loop();
    const tick = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => { active = false; clearTimeout(timer); clearInterval(tick); };
  }, [user, load]);

  useDataChange(['produk', 'taf'], load, { includeOwn: true });

  // Mute di satu tab berlaku untuk tab lain di browser yang sama.
  useEffect(() => {
    const onStorage = (e) => { if (e.key === MUTE_KEY) setMuted(readMuted()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const mute = useCallback((list) => {
    const next = { ...readMuted(), ...Object.fromEntries(list.map((a) => [a.key, a.endAt])) };
    setMuted(next);
    try { localStorage.setItem(MUTE_KEY, JSON.stringify(next)); } catch { /* tetap diam di tab ini */ }
  }, []);

  const ringing = useMemo(() => {
    if (!user) return [];
    const t = now + offset;
    return items.filter((a) => Date.parse(a.startAt) <= t && t < Date.parse(a.endAt) && !muted[a.key]);
  }, [user, items, now, offset, muted]);

  return { ringing, mute };
}
