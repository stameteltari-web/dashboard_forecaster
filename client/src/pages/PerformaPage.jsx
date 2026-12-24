import React, { useState, useEffect, useCallback } from 'react';
import { Award, TrendingUp, Users, CheckCircle2, AlertTriangle, SpellCheck } from 'lucide-react';
import api from '@/api/client';
import { SegmentedTabs } from '@/components/form';
import MetarQualityPanel from '@/components/performa/MetarQualityPanel';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';

const MONTH_LABELS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGS', 'SEP', 'OKT', 'NOV', 'DES'];

export default function PerformaPage() {
  const { user } = useAuth();
  const { forecasters } = useApp();

  const isAdmin = user?.role === 'admin' || user?.role === 'superadmin';
  const myName = user?.display_name || user?.name || user?.username || '';

  const [view, setView] = useState('taf');
  const [year, setYear] = useState(new Date().toISOString().slice(0, 4));
  const [month, setMonth] = useState('');
  const [selectedForecaster, setSelectedForecaster] = useState(isAdmin ? '' : myName);
  const [data, setData] = useState({
    forecasterSummary: [],
    wxSkillSummary: [],
    monthlyTrend: [],
    personalTafs: [],
    qualitySummary: [],
  });
  const [loading, setLoading] = useState(true);

  const loadPerf = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getTafPerformance({
        year,
        month: month || undefined,
        forecaster: selectedForecaster || undefined,
      });
      setData(res);
    } catch (err) {
      console.error('Failed loading performance:', err);
    } finally {
      setLoading(false);
    }
  }, [year, month, selectedForecaster]);

  useEffect(() => {
    loadPerf();
  }, [loadPerf]);

  const activeSummary = selectedForecaster
    ? data.forecasterSummary.find((f) => f.forecaster.toLowerCase() === selectedForecaster.toLowerCase())
    : null;

  const activeWx = selectedForecaster
    ? data.wxSkillSummary.find((f) => f.forecaster.toLowerCase() === selectedForecaster.toLowerCase())
    : null;

  const findQuality = (name) =>
    (data.qualitySummary || []).find((q) => q.forecaster.toLowerCase().trim() === name.toLowerCase().trim()) || null;
  const activeQuality = selectedForecaster ? findQuality(selectedForecaster) : null;

  // Peringkat tetap menurut akurasi; forecaster yang TAF-nya belum diverifikasi tampil di bawah dengan skor kualitas saja.
  const verified = [...(data.forecasterSummary || [])].sort((a, b) => b.akurasiTaf - a.akurasiTaf);
  const verifiedNames = new Set(verified.map((f) => f.forecaster.toLowerCase().trim()));
  const sortedLeaderboard = [
    ...verified,
    ...(data.qualitySummary || [])
      .filter((q) => !verifiedNames.has(q.forecaster.toLowerCase().trim()))
      .sort((a, b) => b.score - a.score)
      .map((q) => ({ forecaster: q.forecaster, tafCount: 0, akurasiTaf: null })),
  ];
  const pct = (v) => (v !== null && v !== undefined ? `${v.toFixed(1)}%` : '-');

  return (
    <div className="w-full px-3 sm:px-4 mt-4 pb-12 space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] p-5 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#182168] text-[#FAC016] flex items-center justify-center shrink-0">
            <Award size={22} />
          </div>
          <div>
            <h1 className="text-lg font-black text-[#182168]">Performa {view === 'taf' ? 'Forecaster (TAF)' : 'Observer (METAR)'}</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {view === 'taf'
                ? 'Akurasi = kecocokan TAF dengan METAR (SOP/024/DM/X/2025). Kualitas = kesesuaian penulisan sandi menurut TAF Validator.'
                : 'Kualitas = kesesuaian penulisan sandi METAR/SPECI dengan Perdeputi BMKG No. 1/2017 menurut METAR Validator. METAR AUTO tidak dihitung.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedTabs size="sm" value={view} onChange={setView} items={[{ id: 'taf', label: 'TAF' }, { id: 'metar', label: 'METAR' }]} />
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white"
          >
            {[2024, 2025, 2026, 2027].map((y) => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white"
          />
          <select
            value={selectedForecaster}
            onChange={(e) => setSelectedForecaster(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white"
          >
            <option value="">{view === 'taf' ? 'Semua Forecaster (Stasiun)' : 'Semua Observer (Stasiun)'}</option>
            {forecasters.map((fc) => (
              <option key={fc.id} value={fc.name}>{fc.name}</option>
            ))}
          </select>
        </div>
      </div>

      {view === 'metar' ? (
        <MetarQualityPanel year={year} month={month} observer={selectedForecaster} onSelectObserver={setSelectedForecaster} />
      ) : (
      <>
      {/* Personal / Selected Forecaster Highlight */}
      {selectedForecaster && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          <div className="bg-[#182168] text-white rounded-2xl p-4 shadow-sm sm:col-span-2 xl:col-span-1">
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#4D99D3]">Forecaster</div>
            <div className="text-base font-black mt-1 truncate">{selectedForecaster}</div>
            <div className="text-2xl font-black text-[#FAC016] mt-2">
              {activeSummary ? `${activeSummary.akurasiTaf.toFixed(1)}%` : '-'}
            </div>
            <div className="text-[11px] text-white/70">Rata-rata Akurasi TAF</div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E6E7E8] p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <SpellCheck size={15} className="text-[#1A499A]" /> Kualitas Sandi TAF
            </div>
            <div className="text-2xl font-black text-[#182168] mt-2">
              {activeQuality ? activeQuality.score.toFixed(1) : '-'}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {activeQuality
                ? `${activeQuality.cleanCount} dari ${activeQuality.tafCount} TAF tanpa temuan`
                : 'Belum ada TAF yang di-assign'}
            </div>
            {activeQuality?.topIssue && (
              <div className="text-xs text-slate-500 mt-0.5">
                Sering dilanggar: {activeQuality.topIssue.label} ({activeQuality.topIssue.count} TAF)
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-[#E6E7E8] p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <TrendingUp size={15} className="text-[#1A499A]" /> Jumlah TAF Diverifikasi
            </div>
            <div className="text-2xl font-black text-[#182168] mt-2">
              {activeSummary ? activeSummary.tafCount : 0}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Total kesalahan: {activeSummary ? activeSummary.totalErrors : 0}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E6E7E8] p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <CheckCircle2 size={15} className="text-emerald-600" /> Skill Wx (POD / FAR)
            </div>
            <div className="text-xl font-black text-emerald-700 mt-2">
              {activeWx ? `${activeWx.pod}% / ${activeWx.far}%` : '-'}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {activeWx ? activeWx.note : 'Belum ada data'}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E6E7E8] p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <AlertTriangle size={15} className="text-amber-600" /> Perlu Perhatian
            </div>
            <div className="text-base font-black text-slate-800 mt-2">
              {activeSummary ? activeSummary.mostErrorParam : '-'}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">Parameter kesalahan terbanyak</div>
          </div>
        </div>
      )}

      {/* Tabel VI SOP: Tren Bulanan JAN..DES */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
          <h2 className="text-xs font-black uppercase tracking-wider text-[#182168]">
            Rekapitulasi Verifikasi Bulanan {year} {selectedForecaster ? `— ${selectedForecaster}` : '— Seluruh Stasiun'}
          </h2>
          <span className="text-[11px] text-slate-400 font-semibold">Tabel VI SOP/024/DM/X/2025</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-center border-collapse">
            <thead className="bg-slate-100 text-slate-700 font-bold">
              <tr>
                <th className="p-2.5 text-left border-b">Unsur Cuaca</th>
                {MONTH_LABELS.map((m) => (
                  <th key={m} className="p-2.5 border-b">{m}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {[
                { key: 'arah', label: 'Arah Angin' },
                { key: 'kec', label: 'Kecepatan Angin' },
                { key: 'vis', label: 'Visibilitas' },
                { key: 'wx', label: 'Presipitasi (Wx)' },
                { key: 'jmlAwan', label: 'Jumlah Awan' },
                { key: 'tinggiAwan', label: 'Tinggi Dasar Awan' },
                { key: 'rataTotal', label: 'Rata-rata Keseluruhan', bold: true },
              ].map((row) => (
                <tr key={row.key} className={row.bold ? 'bg-blue-50/70 font-black text-[#182168]' : 'hover:bg-slate-50'}>
                  <td className="p-2.5 text-left font-bold">{row.label}</td>
                  {data.monthlyTrend.map((m) => (
                    <td key={m.month} className="p-2.5">
                      {m[row.key] !== null && m[row.key] !== undefined ? `${m[row.key].toFixed(1)}%` : '-'}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t-2 border-slate-200 font-bold text-[#182168]">
                <td className="p-2.5 text-left">Kualitas Sandi <span className="font-semibold text-slate-500">(TAF Validator, 0–100)</span></td>
                {data.monthlyTrend.map((m) => (
                  <td key={m.month} className="p-2.5">{m.kualitas != null ? m.kualitas.toFixed(1) : '-'}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Leaderboard Seluruh Forecaster */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
          <Users size={15} className="text-[#1A499A]" />
          <h2 className="text-xs font-black uppercase tracking-wider text-[#182168]">
            Peringkat Kinerja Forecaster
          </h2>
        </div>
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400 font-semibold">Memuat data performa...</div>
        ) : sortedLeaderboard.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 font-semibold">
            Belum ada TAF pada periode ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-center border-collapse">
              <thead className="bg-slate-100 text-slate-700 font-bold">
                <tr>
                  <th className="p-2.5 border-b">#</th>
                  <th className="p-2.5 text-left border-b">Forecaster</th>
                  <th className="p-2.5 border-b">TAF Diverifikasi</th>
                  <th className="p-2.5 border-b">Akurasi TAF</th>
                  <th className="p-2.5 border-b" title="Rata-rata skor TAF Validator untuk semua TAF yang di-assign">Kualitas</th>
                  <th className="p-2.5 border-b">Arah</th>
                  <th className="p-2.5 border-b">Kec</th>
                  <th className="p-2.5 border-b">Vis</th>
                  <th className="p-2.5 border-b">Wx</th>
                  <th className="p-2.5 border-b">Jml Awan</th>
                  <th className="p-2.5 border-b">Tgi Awan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedLeaderboard.map((f, idx) => {
                  const q = findQuality(f.forecaster);
                  return (
                  <tr
                    key={f.forecaster}
                    onClick={() => setSelectedForecaster(f.forecaster)}
                    className="hover:bg-sky-50/50 cursor-pointer"
                  >
                    <td className="p-2.5 font-black text-[#182168]">{f.akurasiTaf !== null ? idx + 1 : '-'}</td>
                    <td className="p-2.5 text-left font-bold text-[#182168]">{f.forecaster}</td>
                    <td className="p-2.5">{f.tafCount}</td>
                    <td className="p-2.5 font-black text-emerald-700">{pct(f.akurasiTaf)}</td>
                    <td className="p-2.5 font-black text-[#182168]" title={q ? `${q.tafCount} TAF: ${q.errors} galat, ${q.warnings} peringatan` : undefined}>
                      {q ? q.score.toFixed(1) : '-'}
                    </td>
                    <td className="p-2.5">{pct(f.arah)}</td>
                    <td className="p-2.5">{pct(f.kec)}</td>
                    <td className="p-2.5">{pct(f.vis)}</td>
                    <td className="p-2.5">{pct(f.wx)}</td>
                    <td className="p-2.5">{pct(f.jmlAwan)}</td>
                    <td className="p-2.5">{pct(f.tinggiAwan)}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
}
