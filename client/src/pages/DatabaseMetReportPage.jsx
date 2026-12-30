import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FileCode2, MessageSquareCode } from 'lucide-react';
import SavedMetReports from '@/components/metReport/SavedMetReports';
import { Button } from '@/components/form';

/** Data Met Report: laporan tersimpan dari Met Report Teks & Generator. Ubah = buka laporannya di Generator. */
export default function DatabaseMetReportPage() {
  const navigate = useNavigate();
  return (
    <div className="mt-4 w-full space-y-5 px-3 pb-12 sm:px-4">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#1A499A] text-white"><FileCode2 size={22} /></span>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-ink">Data Met Report</h1>
            <p className="text-[13px] text-slate-600">MET REPORT dan SPECIAL REPORT yang disalin, dikirim ke WA, atau disimpan petugas.</p>
          </div>
        </div>
        <Button variant="secondary" icon={MessageSquareCode} onClick={() => navigate('/met-report-teks')}>Buat Met Report</Button>
      </section>
      <SavedMetReports onEdit={(item) => navigate('/met-report', { state: { savedReport: item } })} />
    </div>
  );
}
