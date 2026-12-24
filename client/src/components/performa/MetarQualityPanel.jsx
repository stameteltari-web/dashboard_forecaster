import React, { useEffect, useState } from 'react';
import { SpellCheck, CheckCircle2, AlertTriangle, Users } from 'lucide-react';
import api from '@/api/client';

const MONTH_LABELS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGS', 'SEP', 'OKT', 'NOV', 'DES'];
const UNASSIGNED = 'Belum Di-assign';
const sameName = (a, b) => a.toLowerCase().trim() === b.toLowerCase().trim();
const CARD = 'bg-white rounded-2xl border border-[#E6E7E8] p-4 shadow-sm';
const PANEL = 'bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden';
const PANEL_HEAD = 'px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center gap-2';
const PANEL_TITLE = 'text-xs font-black uppercase tracking-wider text-[#182168]';

/** Kualitas sandi METAR/SPECI per observer (skor METAR Validator). */
export default function MetarQualityPanel({ year, month, observer, onSelectObserver }) {
  const [data, setData] = useState({ summary: [], trend: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api.getMetarQuality({ year, month, observer })
      .then((res) => { if (!cancelled) setData(res); })
      .catch((err) => { if (!cancelled) setError(err.message || 'Gagal memuat kualitas METAR.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [year, month, observer]);

  // Baris tanpa observer selalu di bawah dan tidak diberi peringkat.
  const isUnassigned = (r) => r.name === UNASSIGNED;
  const rows = [...data.summary].sort((a, b) => isUnassigned(a) - isUnassigned(b) || b.score - a.score || b.count - a.count);
  const active = observer ? data.summary.find((r) => sameName(r.name, observer)) : null;

  if (error) {
    return <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{error}</div>;
  }

  return (
    <>
      {observer && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-[#182168] text-white rounded-2xl p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-white/80"><SpellCheck size={15} /> Kualitas Sandi METAR</div>
            <div className="text-base font-black mt-1 truncate">{observer}</div>
            <div className="text-2xl font-black text-[#FAC016] mt-1">{active ? active.score.toFixed(1) : '-'}</div>
          </div>
          <div className={CARD}>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500"><CheckCircle2 size={15} className="text-emerald-600" /> Tanpa Temuan</div>
            <div className="text-2xl font-black text-[#182168] mt-2">{active ? `${active.cleanCount} dari ${active.count}` : '-'}</div>
            <div className="text-xs text-slate-500 mt-1">{active ? `${active.errors} galat, ${active.warnings} peringatan` : 'Belum ada METAR yang di-assign'}</div>
          </div>
          <div className={CARD}>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500"><AlertTriangle size={15} className="text-amber-600" /> Sering Dilanggar</div>
            <div className="text-base font-black text-slate-800 mt-2">{active?.topIssue?.label || '-'}</div>
            {active?.topIssue && <div className="text-xs text-slate-500 mt-1">{active.topIssue.count} laporan</div>}
          </div>
        </div>
      )}

      <div className={PANEL}>
        <div className={PANEL_HEAD}>
          <h2 className={PANEL_TITLE}>Kualitas METAR/SPECI Bulanan {year} — {observer || 'Seluruh Stasiun'}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-center border-collapse">
            <thead className="bg-slate-100 text-slate-700 font-bold">
              <tr>
                <th className="p-2.5 text-left border-b">Bulan</th>
                {MONTH_LABELS.map((m) => <th key={m} className="p-2.5 border-b">{m}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr className="font-black text-[#182168]">
                <td className="p-2.5 text-left">Kualitas (0–100)</td>
                {data.trend.map((t, i) => <td key={i} className="p-2.5">{t.score !== null ? t.score.toFixed(1) : '-'}</td>)}
              </tr>
              <tr>
                <td className="p-2.5 text-left font-bold">Jumlah laporan</td>
                {data.trend.map((t, i) => <td key={i} className="p-2.5">{t.count || '-'}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className={PANEL}>
        <div className={PANEL_HEAD}>
          <Users size={15} className="text-[#1A499A]" />
          <h2 className={PANEL_TITLE}>Kualitas Sandi per Observer</h2>
        </div>
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500 font-semibold">Memuat kualitas METAR...</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 font-semibold">Belum ada METAR pada periode ini.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-center border-collapse">
              <thead className="bg-slate-100 text-slate-700 font-bold">
                <tr>
                  <th className="p-2.5 border-b">#</th>
                  <th className="p-2.5 text-left border-b">Observer</th>
                  <th className="p-2.5 border-b">Laporan</th>
                  <th className="p-2.5 border-b">Kualitas</th>
                  <th className="p-2.5 border-b">Tanpa Temuan</th>
                  <th className="p-2.5 border-b">Galat</th>
                  <th className="p-2.5 border-b">Peringatan</th>
                  <th className="p-2.5 text-left border-b">Sering Dilanggar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, i) => (
                  <tr
                    key={r.name}
                    onClick={isUnassigned(r) ? undefined : () => onSelectObserver(r.name)}
                    className={isUnassigned(r) ? '' : 'hover:bg-sky-50/50 cursor-pointer'}
                  >
                    <td className="p-2.5 font-black text-[#182168]">{isUnassigned(r) ? '-' : i + 1}</td>
                    <td className="p-2.5 text-left font-bold text-[#182168]">{r.name}</td>
                    <td className="p-2.5">{r.count}</td>
                    <td className="p-2.5 font-black text-[#182168]">{r.score.toFixed(1)}</td>
                    <td className="p-2.5">{r.cleanCount}</td>
                    <td className="p-2.5">{r.errors}</td>
                    <td className="p-2.5">{r.warnings}</td>
                    <td className="p-2.5 text-left">{r.topIssue ? `${r.topIssue.label} (${r.topIssue.count})` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
