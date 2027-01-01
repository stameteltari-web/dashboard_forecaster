import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { TriangleAlert, UserRound } from 'lucide-react';
import api from '@/api/client';
import { Badge, Button, SegmentedTabs } from '@/components/form';
import DutyCalendar from '@/components/jadwal/DutyCalendar';
import ShiftChip from '@/components/jadwal/ShiftChip';
import SwapForm from '@/components/jadwal/SwapForm';
import SwapList from '@/components/jadwal/SwapList';
import ActivityTab from '@/components/profile/ActivityTab';
import PerformanceTab from '@/components/profile/PerformanceTab';
import SettingsTab from '@/components/profile/SettingsTab';
import SummaryTab from '@/components/profile/SummaryTab';
import { useAuth } from '@/context/AuthContext';
import { useDataChange } from '@/hooks/useRealtime';
import { reloadSwaps, useMySwaps, useSwapInbox } from '@/hooks/useSwapInbox';
import { shiftHours } from '@/utils/schedule';
import { nameOf, roleLabelOf } from '@/utils/userRole';

const TABS = [
  { id: 'ringkasan', label: 'Ringkasan' },
  { id: 'performa', label: 'Performa' },
  { id: 'jadwal', label: 'Jadwal Dinas' },
  { id: 'tukar', label: 'Tukar Dinas' },
  { id: 'aktivitas', label: 'Aktivitas' },
  { id: 'pengaturan', label: 'Pengaturan' },
];

function TodayDuty() {
  const [duty, setDuty] = useState(null);
  const load = useCallback(() => { api.getMyTodaySop().then(setDuty).catch(() => setDuty(null)); }, []);
  useEffect(load, [load]);
  useDataChange(['jadwal'], load, { includeOwn: true });
  if (!duty) return null;
  const { activeShift, activeEntry } = duty;
  return (
    <div className="sm:text-right">
      <p className="text-xs text-ink-soft">Dinas hari ini</p>
      {activeShift ? (
        <>
          <p className="mt-1 text-sm font-semibold text-ink"><ShiftChip code={activeEntry?.shift_label || activeShift.code} codes={[activeShift]} className="mr-2" />{activeShift.name}</p>
          <p className="mt-0.5 text-xs text-ink-soft">{shiftHours(activeShift)}</p>
        </>
      ) : <p className="mt-1 text-sm text-ink">{duty.hasPublishedSchedule ? 'Tidak ada jadwal' : 'Jadwal belum diterbitkan'}</p>}
    </div>
  );
}

/** Profil Saya: performa, jadwal, dan tukar dinas lebih dulu; pengaturan akun paling akhir. */
export default function ProfilePage() {
  const { user, verifyAuth } = useAuth();
  const [params, setParams] = useSearchParams();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const inbox = useSwapInbox();
  const swaps = useMySwaps();
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'ringkasan';
  const go = (id, extra = {}) => setParams(id === 'ringkasan' ? {} : { tab: id, ...extra });

  const load = useCallback(() => api.getProfile().then((p) => { setProfile(p); setError(''); }).catch((err) => setError(err.message || 'Gagal memuat profil.')), []);
  useEffect(() => { load(); }, [load]);

  const name = nameOf(user);
  const empty = profile ? [!profile.nip && 'NIP', !profile.ttd_path && 'tanda tangan'].filter(Boolean) : [];
  const swapDate = params.get('tgl');

  return (
    <div className="mt-4 w-full space-y-4 px-3 pb-8 sm:px-4">
      <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-sunken text-ink-soft">
              {user.avatar_path ? <img src={user.avatar_path} alt="" className="size-full object-cover" /> : <UserRound size={36} aria-hidden="true" />}
            </span>
            <div className="min-w-0">
              <h1 className="font-display text-xl font-semibold leading-tight text-ink">{name}</h1>
              <div className="mt-1.5"><Badge tone="info">{roleLabelOf(user)}</Badge></div>
              {user.motto && <p className="mt-2 max-w-xl text-sm text-ink-soft">{user.motto}</p>}
            </div>
          </div>
          <TodayDuty />
        </div>
        {empty.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="flex items-start gap-2 text-sm text-amber-800"><TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> {empty.join(' dan ').replace(/^t/, 'T')} belum diisi. Dipakai di Metar Document dan PDF produk.</p>
            {tab !== 'pengaturan' && <Button size="sm" variant="secondary" onClick={() => go('pengaturan')}>Lengkapi</Button>}
          </div>
        )}
      </section>

      <SegmentedTabs value={tab} onChange={(id) => go(id)} items={TABS.map((t) => (t.id === 'tukar' && inbox ? { ...t, label: `Tukar Dinas (${inbox})` } : t))} />

      {tab === 'ringkasan' && <SummaryTab user={user} name={name} onTab={go} />}
      {tab === 'performa' && <PerformanceTab user={user} name={name} />}
      {tab === 'jadwal' && <DutyCalendar onPick={(date) => go('tukar', { tgl: date })} />}
      {tab === 'tukar' && (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <SwapForm key={swapDate || ''} initialDate={/^\d{4}-\d{2}-\d{2}$/.test(swapDate || '') ? swapDate : ''} onSent={() => reloadSwaps(user.id)} />
          <div className="-order-1 xl:order-none"><SwapList userId={user.id} {...swaps} onChanged={() => reloadSwaps(user.id)} /></div>
        </div>
      )}
      {tab === 'aktivitas' && <ActivityTab />}
      {tab === 'pengaturan' && (profile
        ? <SettingsTab profile={profile} onChanged={() => { load(); verifyAuth(); }} />
        : <p role={error ? 'alert' : undefined} className="text-sm text-ink-soft">{error || 'Memuat profil…'}</p>)}
    </div>
  );
}
