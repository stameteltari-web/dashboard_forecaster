import React from 'react';
import { CloudSun, RadioTower } from 'lucide-react';
import { ModalWrapper } from '@/components/Modals';
import { Badge } from '@/components/form';
import { useAuth } from '@/context/AuthContext';
import { useDashboardMode } from '@/context/DashboardModeContext';
import { suggestedMode } from '@/utils/dashboardMode';
import { nameOf } from '@/utils/userRole';

const OPTIONS = [
  {
    id: 'observer', label: 'Observer', icon: RadioTower,
    isi: 'METAR, Met Report, Metar Document, dan ME.45.',
    alarm: 'Alarm produk forecaster tidak berbunyi.',
  },
  {
    id: 'forecaster', label: 'Forecaster', icon: CloudSun,
    isi: 'Harian, Mingguan, Bandara, TAF, Flight Document, dan WXREV.',
    alarm: 'Alarm produk berbunyi sesuai jamnya.',
  },
];

/** Ditanyakan sekali setelah login, di halaman Dashboard. */
export default function DashboardModeChooser() {
  const { user } = useAuth();
  const { chosen, setMode } = useDashboardMode();
  if (!user || chosen) return null;
  const suggested = suggestedMode(user);

  return (
    <ModalWrapper isOpen overlayClass="bg-[#182168]/80">
      <section role="dialog" aria-modal="true" aria-labelledby="mode-title" className="max-h-[92dvh] w-[min(44rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-surface p-5 text-ink shadow-2xl sm:p-7">
        <h2 id="mode-title" className="font-display text-xl font-semibold">Selamat datang, {nameOf(user)}</h2>
        <p className="mt-1 text-sm text-ink-soft">Pilih dashboard untuk sesi ini.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {OPTIONS.map(({ id, label, icon: Icon, isi, alarm }) => (
            <button
              key={id}
              type="button"
              autoFocus={id === suggested}
              onClick={() => setMode(id)}
              className="group flex flex-col items-start rounded-2xl border-2 border-line p-5 text-left outline-none transition-colors hover:border-[#1A499A] hover:bg-sunken focus-visible:border-[#1A499A] focus-visible:ring-4 focus-visible:ring-[#4D99D3]/30"
            >
              <span className="flex w-full items-start justify-between gap-2">
                <span className="flex size-12 items-center justify-center rounded-xl bg-[#1A499A] text-white"><Icon size={24} aria-hidden="true" /></span>
                {id === suggested && <Badge tone="info">Sesuai divisi Anda</Badge>}
              </span>
              <span className="mt-4 font-display text-lg font-semibold text-ink">{label}</span>
              <span className="mt-1 text-sm font-normal text-ink-soft">{isi}</span>
              <span className="mt-3 text-xs font-normal text-ink-soft">{alarm}</span>
            </button>
          ))}
        </div>
        <p className="mt-5 text-sm text-ink-soft">Bisa diganti kapan saja di menu profil. Pilihan tersimpan sampai Anda logout, dan semua halaman tetap bisa dibuka di kedua dashboard.</p>
      </section>
    </ModalWrapper>
  );
}
