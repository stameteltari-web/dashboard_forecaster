import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellRing, VolumeX } from 'lucide-react';
import { Button } from '@/components/form';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useProductAlarms } from '@/hooks/useProductAlarms';
import { startAlarmSound } from '@/utils/alarmSound';
import { watchAlarmSound } from '@/utils/alarmSoundPreference';

/** Alarm jam produk, dipasang sekali di App. Berbunyi sampai produk selesai atau di-mute. */
export default function ProductAlarm() {
  const { ringing, mute } = useProductAlarms();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [audible, setAudible] = useState(true);
  const active = ringing.length > 0;

  useEffect(() => (user?.id ? watchAlarmSound(user.id) : undefined), [user?.id]);
  useEffect(() => (active ? startAlarmSound(setAudible) : undefined), [active]);

  if (!active) return null;

  const handleMute = (list) => {
    mute(list);
    showToast(`Alarm ${list.map((a) => a.label).join(', ')} dimatikan. Alarm waktu berikutnya tetap berbunyi.`, 'info');
  };

  return (
    <section
      role="alert"
      aria-label="Alarm produk"
      className="fixed inset-x-3 bottom-4 z-[10001] mx-auto max-w-lg rounded-2xl border border-line border-t-4 border-t-[#DD101A] bg-surface p-4 shadow-2xl"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
          <BellRing size={18} className="text-[#DD101A] motion-safe:animate-pulse" aria-hidden="true" />
          Waktunya produk dikerjakan
        </h2>
        {ringing.length > 1 && (
          <Button variant="ghost" size="sm" icon={VolumeX} onClick={() => handleMute(ringing)}>Mute semua</Button>
        )}
      </div>
      {!audible && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-ink">Browser menahan suara. Klik di mana saja untuk membunyikan alarm.</p>
      )}
      <ul className="mt-2 max-h-60 divide-y divide-line overflow-y-auto">
        {ringing.map((a) => (
          <li key={a.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0 flex-1 basis-52">
              <p className="text-sm font-bold text-ink">{a.label}</p>
              <p className="text-xs text-ink-soft">{a.detail}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="primary" size="sm" onClick={() => navigate(a.link.path, { state: a.link.state })}>Buka</Button>
              <Button variant="secondary" size="sm" icon={VolumeX} onClick={() => handleMute([a])} aria-label={`Mute alarm ${a.label}`}>Mute</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
