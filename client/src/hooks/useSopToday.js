import { useEffect, useMemo, useState } from 'react';
import api from '@/api/client';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { witaToday } from '@/utils/schedule';

/**
 * SOP shift hari ini beserta checklist akun (localStorage per hari WITA), sama di dashboard dan halaman Profil.
 * duty: respons GET /schedules/my/today-sop (null selama memuat).
 */
export function useSopToday() {
  const { sop } = useApp();
  const { user, isAuthenticated } = useAuth();
  const [duty, setDuty] = useState(null);
  const [checklist, setChecklist] = useState({});

  useEffect(() => {
    if (!isAuthenticated) { setDuty(null); return; }
    api.getMyTodaySop().then(setDuty).catch(() => setDuty(null));
  }, [isAuthenticated, user?.id]);

  const { shift, points } = useMemo(() => {
    if (duty?.activeShift && duty.sopItems?.length) return { shift: duty.activeShift.code, points: duty.sopItems.map((i) => i.task) };
    const hour = new Date(Date.now() + 8 * 3600000).getUTCHours();
    if (Array.isArray(sop?.tasks)) {
      return { shift: (sop.shift || (hour >= 7 && hour < 13 ? 'Pagi' : hour >= 13 && hour < 19 ? 'Siang' : 'Malam')).toLowerCase(), points: sop.tasks };
    }
    const fallback = hour >= 7 && hour < 19 ? 'pagi' : 'malam';
    return { shift: fallback, points: sop?.content?.[fallback] || [] };
  }, [sop, duty]);

  const storageKey = `forecaster_checklist_${user?.username || user?.name || 'guest'}_${witaToday()}`;
  useEffect(() => {
    try { setChecklist(JSON.parse(localStorage.getItem(storageKey)) || {}); } catch { setChecklist({}); }
  }, [storageKey]);

  const isDone = (i) => Boolean(checklist[`${shift}_${i}`]);
  const toggle = (i) => {
    if (!isAuthenticated) return;
    const next = { ...checklist, [`${shift}_${i}`]: !isDone(i) };
    setChecklist(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* abaikan */ }
  };
  return { sop, duty, shift, points, isDone, toggle, doneCount: points.filter((_, i) => isDone(i)).length };
}
