import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { CLIENT_ID } from '@/utils/clientId';
import { announceEditing, subscribeChanges } from '@/utils/realtime';
import { useRealtimeState } from '@/hooks/useRealtime';

const BEAT_MS = 60000;
const IDLE_MS = 10 * 60000; // form yang ditinggal > 10 menit tidak lagi dianggap sedang diedit

/**
 * useEditPresence — umumkan form yang sedang diedit dan pantau orang lain di tanggal/jam yang sama.
 * Hanya memperingatkan, tidak mengunci.
 *
 * @param {string}  cfg.form    harian | mingguan | bandara | aerodrome | flight | lewotobi | siaran-pers | taf
 * @param {string}  cfg.kunci   Penanda tanggal/jam, sama dengan formKeyOf di server/utils/realtimeEvents.js
 * @param {string}  cfg.label   Teks yang dilihat pengguna lain, mis. "28-12-2026 06.00 UTC"
 * @param {boolean} cfg.active  Form sedang diedit (tidak terkunci)
 * @returns {{ others, saved, dismissSaved, confirmOverwrite }}
 */
export function useEditPresence({ form, kunci, label, active }) {
  const { user } = useAuth();
  const { presence } = useRealtimeState();
  const [savedEvent, setSavedEvent] = useState(null);
  const on = Boolean(active && kunci);

  useEffect(() => {
    if (!on) return undefined;
    const target = { form, kunci, label };
    let lastInput = Date.now();
    let announced = true;
    announceEditing(target);
    const beat = setInterval(() => {
      if (Date.now() - lastInput < IDLE_MS) announceEditing(target);
      else if (announced) { announced = false; announceEditing(null); }
    }, BEAT_MS);
    const onInput = () => {
      lastInput = Date.now();
      if (!announced) { announced = true; announceEditing(target); }
    };
    const onLeave = () => announceEditing(null);
    const events = ['pointerdown', 'keydown'];
    events.forEach((e) => window.addEventListener(e, onInput, true));
    window.addEventListener('pagehide', onLeave);
    return () => {
      clearInterval(beat);
      events.forEach((e) => window.removeEventListener(e, onInput, true));
      window.removeEventListener('pagehide', onLeave);
      onLeave();
    };
  }, [on, form, kunci, label]);

  // Data tanggal/jam ini disimpan dari tab atau komputer lain selama form terbuka.
  useEffect(() => {
    if (!on) return undefined;
    return subscribeChanges((c) => {
      if (c.form !== form || c.kunci !== kunci || c.cid === CLIENT_ID || !['create', 'update'].includes(c.activity)) return;
      setSavedEvent({ form, kunci, name: c.by?.name || 'pengguna lain', self: c.by?.id === user?.id, at: c.at });
    });
  }, [on, form, kunci, user?.id]);

  const saved = on && savedEvent?.form === form && savedEvent.kunci === kunci ? savedEvent : null;
  const others = kunci
    ? presence.filter((p) => p.form === form && p.kunci === kunci && p.cid !== CLIENT_ID)
      .map((p) => ({ ...p, self: p.userId === user?.id }))
    : [];

  const dismissSaved = useCallback(() => setSavedEvent(null), []);

  /** Panggil sebelum menyimpan: minta konfirmasi bila akan menimpa simpanan orang lain. */
  const confirmOverwrite = () => {
    if (!saved) return true;
    const ok = window.confirm(`Data ini baru saja disimpan oleh ${saved.self ? 'akun Anda di tab atau komputer lain' : saved.name}. Menyimpan sekarang akan menimpanya. Lanjutkan?`);
    if (ok) dismissSaved();
    return ok;
  };

  return { others, saved, dismissSaved, confirmOverwrite };
}
