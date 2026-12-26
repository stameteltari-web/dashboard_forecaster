import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import api from '@/api/client';
import { SegmentedTabs } from '@/components/form';
import VerifikasiTab from '@/components/prakicu/VerifikasiTab';
import InputPrakicuTab from '@/components/prakicu/InputPrakicuTab';
import CurahHujanTab from '@/components/prakicu/CurahHujanTab';

const TABS = [
  { id: 'verifikasi', label: 'Verifikasi Bulanan', View: VerifikasiTab },
  { id: 'prakicu', label: 'Input Prakicu', View: InputPrakicuTab },
  { id: 'ch', label: 'Curah Hujan', View: CurahHujanTab },
];

/** Verifikasi prakicu harian 22 kab/kota terhadap curah hujan. Bulan terpilih dipakai bersama ketiga tab. */
export default function PrakicuVerifikatorPage() {
  const [options, setOptions] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('verifikasi');
  const [month, setMonth] = useState(null);

  useEffect(() => {
    api.getPrakicuOptions()
      .then((res) => { setOptions(res); setMonth(res.today.slice(0, 7)); })
      .catch((err) => setError(err.message || 'Gagal memuat halaman.'));
  }, []);

  const { View } = TABS.find((t) => t.id === tab);
  return (
    <div className="w-full px-3 sm:px-4 mt-4 pb-8 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="hidden sm:flex w-11 h-11 rounded-xl bg-[#1A499A]/10 text-[#1A499A] items-center justify-center shrink-0"><ShieldCheck size={22} aria-hidden="true" /></span>
          <div>
            <h1 className="font-display text-xl font-semibold text-[#182168]">Prakicu Verifikator</h1>
            <p className="text-[13px] text-slate-600">Prakiraan hujan harian 22 kab/kota dibandingkan dengan curah hujan</p>
          </div>
        </div>
        {options?.ready && <SegmentedTabs items={TABS} value={tab} onChange={setTab} />}
      </header>

      {error && <p role="alert" className="rounded-xl border border-[#DD101A]/30 bg-[#DD101A]/5 px-4 py-3 text-sm font-semibold text-[#DD101A]">{error}</p>}
      {!error && !options && <p className="text-sm text-slate-600" aria-live="polite">Memuat…</p>}
      {options && !options.ready && <p role="status" className="rounded-xl border border-[#FAC016]/50 bg-[#FAC016]/10 px-4 py-3 text-sm text-[#7a5a00]">Tabel untuk halaman ini belum dibuat. Admin perlu menjalankan migration 039 di server.</p>}
      {options?.ready && month && <View month={month} setMonth={setMonth} options={options} />}
    </div>
  );
}
