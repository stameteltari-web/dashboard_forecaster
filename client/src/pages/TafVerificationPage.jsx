import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart3,
  Play,
  RotateCcw,
  FileDown,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ShieldAlert,
  X,
  Sparkles,
  Loader2,
  Copy,
} from 'lucide-react';
import api from '@/api/client';
import { useApp } from '@/context/AppContext';

export default function TafVerificationPage() {
  const { forecasters } = useApp();

  const [evaluated, setEvaluated] = useState([]);
  const [recap, setRecap] = useState({
    forecasterSummary: [],
    wxSkillSummary: [],
    changeGroupSummary: [],
    blindspotSummary: [],
    criticalLogs: [],
  });
  const [availableDates, setAvailableDates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [skipLogs, setSkipLogs] = useState([]);

  const [activeTab, setActiveTab] = useState('rincian');
  const [filterMonth, setFilterMonth] = useState(new Date().toISOString().slice(0, 7));
  const [filterDate, setFilterDate] = useState('');
  const [filterForecaster, setFilterForecaster] = useState('');
  const [pdfDate, setPdfDate] = useState(new Date().toISOString().slice(0, 10));
  const [printing, setPrinting] = useState(false);
  const [pdfWarning, setPdfWarning] = useState(null); // { date, total, running[] }
  const [summary, setSummary] = useState(null); // { summary, source, aiError, period }
  const [summarizing, setSummarizing] = useState(false);

  const periodLabel = filterDate
    ? `tanggal ${filterDate}`
    : `bulan ${filterMonth}${filterForecaster ? ` (forecaster ${filterForecaster})` : ''}`;

  const loadResults = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getTafVerificationResults({
        date: filterDate || undefined,
        month: !filterDate ? filterMonth : undefined,
        forecaster: filterForecaster || undefined,
      });
      setEvaluated(res.evaluated || []);
      setSummary(null);
      setRecap(
        res.recapitulation || {
          forecasterSummary: [],
          wxSkillSummary: [],
          changeGroupSummary: [],
          blindspotSummary: [],
          criticalLogs: [],
        }
      );
      const dates = res.availableDates || [];
      setAvailableDates(dates);
      if (dates.length > 0 && !filterDate) {
        setPdfDate((prev) => (dates.includes(prev) ? prev : dates[0]));
      }
    } catch (err) {
      setError(err.message || 'Gagal memuat hasil verifikasi TAF.');
    } finally {
      setLoading(false);
    }
  }, [filterDate, filterMonth, filterForecaster]);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  const handleRunVerification = async (resetAll = false) => {
    setRunning(true);
    setError('');
    setNotice('');
    setSkipLogs([]);
    try {
      const res = await api.runTafVerification({
        date: filterDate || undefined,
        month: !filterDate && !resetAll ? filterMonth : undefined,
        resetAll,
      });
      setNotice(`Verifikasi selesai: ${res.verifiedCount} TAF berhasil diverifikasi.`);
      setSkipLogs(res.skipLogs || []);
      await loadResults();
    } catch (err) {
      setError(err.message || 'Gagal menjalankan proses verifikasi.');
    } finally {
      setRunning(false);
    }
  };

  const downloadPdf = async (target) => {
    setPrinting(true);
    setError('');
    try {
      const { blob, fileName } = await api.downloadTafReportPdf(target);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setError(err.message || 'Gagal mencetak laporan PDF.');
    } finally {
      setPrinting(false);
    }
  };

  // Sebelum cetak: cek TAF yang verifikasinya belum genap 12 jam (masih berjalan)
  const handleDownloadPdf = async () => {
    const target = filterDate || pdfDate;
    if (!target) {
      setError('Pilih tanggal terlebih dahulu untuk mencetak laporan PDF.');
      return;
    }
    setPrinting(true);
    setError('');
    try {
      const check = await api.checkTafReport(target);
      if (!check.total) {
        setError(`Tidak ada TAF yang dapat diverifikasi untuk tanggal ${target}.`);
        setPrinting(false);
        return;
      }
      if (check.running?.length) {
        setPdfWarning({ date: target, total: check.total, running: check.running });
        setPrinting(false);
        return;
      }
    } catch (err) {
      setError(err.message || 'Gagal memeriksa data laporan.');
      setPrinting(false);
      return;
    }
    await downloadPdf(target);
  };

  const handleSummarize = async () => {
    setSummarizing(true);
    setError('');
    try {
      const res = await api.summarizeTafRecap(recap, periodLabel);
      setSummary({ ...res, period: periodLabel });
    } catch (err) {
      setError(err.message || 'Gagal membuat ringkasan.');
    } finally {
      setSummarizing(false);
    }
  };

  const verCellClass = (val) => {
    if (val === 'B') return 'bg-emerald-100 text-emerald-800 font-bold';
    if (val === 'S') return 'bg-red-100 text-red-800 font-bold';
    return 'bg-slate-100 text-slate-400';
  };

  return (
    <div className="w-full px-3 sm:px-4 mt-4 pb-12 space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] p-5 shadow-sm flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#182168] text-[#FAC016] flex items-center justify-center shrink-0">
            <BarChart3 size={22} />
          </div>
          <div>
            <h1 className="text-lg font-black text-[#182168]">Verifikasi TAF vs METAR/SPECI</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Evaluasi 12 jam pertama validitas (6 parameter) sesuai SOP BMKG No. SOP/024/DM/X/2025.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={running}
            onClick={() => handleRunVerification(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#182168] text-white text-xs font-bold hover:bg-[#1A499A] shadow-sm disabled:opacity-60"
          >
            <Play size={14} />
            {running ? 'Memproses...' : 'Jalankan Verifikasi (+12 Jam)'}
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => handleRunVerification(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RotateCcw size={14} />
            Hitung Ulang Semua
          </button>
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1">
            <select
              value={filterDate || pdfDate}
              onChange={(e) => setPdfDate(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-700 outline-none"
              aria-label="Tanggal PDF"
            >
              {availableDates.length === 0 ? (
                <option value={pdfDate}>{pdfDate}</option>
              ) : (
                availableDates.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))
              )}
            </select>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={printing}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-60"
            >
              {printing ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
              {printing ? 'Menyiapkan...' : 'Cetak PDF'}
            </button>
          </div>
        </div>
      </div>

      {pdfWarning && (
        <RunningTafWarning
          warning={pdfWarning}
          onCancel={() => setPdfWarning(null)}
          onConfirm={() => {
            const target = pdfWarning.date;
            setPdfWarning(null);
            downloadPdf(target);
          }}
        />
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}><X size={14} /></button>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center justify-between">
          <span className="flex items-center gap-2"><CheckCircle2 size={15} /> {notice}</span>
          <button type="button" onClick={() => setNotice('')}><X size={14} /></button>
        </div>
      )}
      {skipLogs.length > 0 && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
          <div className="font-bold flex items-center gap-1.5">
            <AlertTriangle size={14} /> Catatan TAF yang dilewati ({skipLogs.length}):
          </div>
          <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
            {skipLogs.slice(0, 8).map((l, idx) => <li key={idx}>{l}</li>)}
          </ul>
        </div>
      )}

      {/* Filter & Tabs */}
      <div className="bg-white rounded-2xl border border-[#E6E7E8] p-4 shadow-sm flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Bulan</label>
            <input
              type="month"
              value={filterMonth}
              onChange={(e) => { setFilterMonth(e.target.value); setFilterDate(''); }}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Tanggal Spesifik</label>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Filter Forecaster</label>
            <select
              value={filterForecaster}
              onChange={(e) => setFilterForecaster(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
            >
              <option value="">Semua Forecaster</option>
              {forecasters.map((fc) => (
                <option key={fc.id} value={fc.name}>{fc.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('rincian')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'rincian' ? 'bg-[#182168] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rincian Harian ({evaluated.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rekap')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'rekap' ? 'bg-[#182168] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rekapitulasi &amp; Analitik
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-[#E6E7E8] p-10 text-center text-xs font-semibold text-slate-400">
          Memuat hasil verifikasi...
        </div>
      ) : evaluated.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E6E7E8] p-10 text-center space-y-2">
          <p className="text-sm font-bold text-slate-600">Belum ada hasil verifikasi pada periode ini.</p>
          <p className="text-xs text-slate-400">
            Pastikan data TAF dan METAR sudah tersedia di menu Database, lalu klik &quot;Jalankan Verifikasi (+12 Jam)&quot;.
          </p>
        </div>
      ) : activeTab === 'rincian' ? (
        <div className="space-y-4">
          {evaluated.map((ev) => {
            const endJam = String((parseInt(ev.jamStr, 10) + 12) % 24).padStart(2, '0');
            return (
              <div key={ev.tafId} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                {/* Block Header */}
                <div className="bg-[#0f172a] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="font-black text-[#FAC016]">
                      TAF VALIDITAS {ev.jamStr}:00 UTC • {ev.tglStr}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-semibold">
                      PERIODE {ev.jamStr}:00 - {endJam}:00 UTC
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        ev.isComplete ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'
                      }`}
                    >
                      <Clock size={12} /> {ev.statusLabel}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-600 text-white text-[11px] font-bold">
                      {ev.obsCount} METAR/SPECI
                    </span>
                  </div>
                </div>

                {/* Meta Row */}
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-4">
                    <div>
                      <span className="text-slate-400 font-bold uppercase text-[10px]">Forecaster: </span>
                      <span className="font-black text-[#182168]">{ev.forecaster}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 font-bold uppercase text-[10px]">Verifikator: </span>
                      <span className="font-semibold text-slate-700">{ev.verifikator}</span>
                    </div>
                  </div>
                  <div className="px-3 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-black text-xs">
                    Akurasi TAF: {ev.rataTotal.toFixed(1)}%
                  </div>
                </div>

                {/* Sandi TAF */}
                <div className="px-4 py-2 bg-white border-b border-slate-200 font-mono text-[11px] text-slate-800">
                  <span className="font-bold text-slate-400 mr-2">SANDI TAF:</span>
                  {ev.sandiTaf}
                </div>

                {/* 21-Column Verification Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-center border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-200 text-slate-800 font-bold">
                        <th rowSpan={2} className="border border-slate-300 px-2 py-1.5">Waktu</th>
                        <th rowSpan={2} className="border border-slate-300 px-2 py-1.5">Change Group</th>
                        <th rowSpan={2} className="border border-slate-300 px-2 py-1.5 text-left min-w-[230px]">Sandi METAR Aktual</th>
                        <th colSpan={3} className="border border-slate-300 px-1 py-1">Arah</th>
                        <th colSpan={3} className="border border-slate-300 px-1 py-1">Kec</th>
                        <th colSpan={3} className="border border-slate-300 px-1 py-1">Vis</th>
                        <th colSpan={3} className="border border-slate-300 px-1 py-1">Wx</th>
                        <th colSpan={3} className="border border-slate-300 px-1 py-1">Jml Awan</th>
                        <th colSpan={3} className="border border-slate-300 px-1 py-1">Tgi Awan</th>
                      </tr>
                      <tr className="bg-slate-100 text-slate-600 font-bold text-[10px]">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <React.Fragment key={i}>
                            <th className="border border-slate-300 px-1.5 py-1">T</th>
                            <th className="border border-slate-300 px-1.5 py-1">M</th>
                            <th className="border border-slate-300 px-1.5 py-1">V</th>
                          </React.Fragment>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(ev.detailRows || []).map((r, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50">
                          <td className="border border-slate-200 px-2 py-1 font-semibold">{r[0]}</td>
                          <td className="border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-600">{r[1]}</td>
                          <td className="border border-slate-200 px-2 py-1 text-left font-mono text-[10px]">{r[2]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[3]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[4]}</td>
                          <td className={`border border-slate-200 px-1.5 py-1 ${verCellClass(r[5])}`}>{r[5]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[6]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[7]}</td>
                          <td className={`border border-slate-200 px-1.5 py-1 ${verCellClass(r[8])}`}>{r[8]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[9]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[10]}</td>
                          <td className={`border border-slate-200 px-1.5 py-1 ${verCellClass(r[11])}`}>{r[11]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[12]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[13]}</td>
                          <td className={`border border-slate-200 px-1.5 py-1 ${verCellClass(r[14])}`}>{r[14]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[15]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[16]}</td>
                          <td className={`border border-slate-200 px-1.5 py-1 ${verCellClass(r[17])}`}>{r[17]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[18]}</td>
                          <td className="border border-slate-200 px-1.5 py-1">{r[19]}</td>
                          <td className={`border border-slate-200 px-1.5 py-1 ${verCellClass(r[20])}`}>{r[20]}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-blue-50 text-blue-800 font-black">
                        <td colSpan={3} className="border border-slate-300 px-3 py-1.5 text-right">
                          PERSENTASE AKURASI PER PARAMETER (%)
                        </td>
                        <td colSpan={3} className="border border-slate-300 py-1.5">{ev.pct.arah.toFixed(1)}%</td>
                        <td colSpan={3} className="border border-slate-300 py-1.5">{ev.pct.kec.toFixed(1)}%</td>
                        <td colSpan={3} className="border border-slate-300 py-1.5">{ev.pct.vis.toFixed(1)}%</td>
                        <td colSpan={3} className="border border-slate-300 py-1.5">{ev.pct.precip.toFixed(1)}%</td>
                        <td colSpan={3} className="border border-slate-300 py-1.5">{ev.pct.jmlAwan.toFixed(1)}%</td>
                        <td colSpan={3} className="border border-slate-300 py-1.5">
                          {ev.pct.tinggiAwan !== null ? `${ev.pct.tinggiAwan.toFixed(1)}%` : '-'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Tab Rekapitulasi 5 Tabel */
        <div className="space-y-5">
          <RecapSummaryPanel
            summary={summary}
            summarizing={summarizing}
            disabled={recap.forecasterSummary.length === 0}
            periodLabel={periodLabel}
            onSummarize={handleSummarize}
          />
          {/* Tabel 1: Kinerja Forecaster */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-[#0284c7] text-white font-black text-xs uppercase tracking-wider">
              1. Rekapitulasi Kinerja per Forecaster
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-center border-collapse">
                <thead className="bg-slate-100 text-slate-700 font-bold">
                  <tr>
                    <th className="p-2.5 text-left border-b">Forecaster</th>
                    <th className="p-2.5 border-b">Jml TAF</th>
                    <th className="p-2.5 border-b">Akurasi TAF</th>
                    <th className="p-2.5 border-b">Jml Salah</th>
                    <th className="p-2.5 border-b">Kesalahan Terbanyak</th>
                    <th className="p-2.5 border-b">Arah</th>
                    <th className="p-2.5 border-b">Kec</th>
                    <th className="p-2.5 border-b">Vis</th>
                    <th className="p-2.5 border-b">Wx</th>
                    <th className="p-2.5 border-b">Jml Awan</th>
                    <th className="p-2.5 border-b">Tgi Awan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recap.forecasterSummary.map((r) => (
                    <tr key={r.forecaster} className="hover:bg-slate-50">
                      <td className="p-2.5 text-left font-bold text-[#182168]">{r.forecaster}</td>
                      <td className="p-2.5">{r.tafCount}</td>
                      <td className="p-2.5 font-black text-emerald-700">{r.akurasiTaf.toFixed(1)}%</td>
                      <td className="p-2.5">{r.totalErrors}</td>
                      <td className="p-2.5">{r.mostErrorParam}</td>
                      <td className="p-2.5">{r.arah.toFixed(1)}%</td>
                      <td className="p-2.5">{r.kec.toFixed(1)}%</td>
                      <td className="p-2.5">{r.vis.toFixed(1)}%</td>
                      <td className="p-2.5">{r.wx.toFixed(1)}%</td>
                      <td className="p-2.5">{r.jmlAwan.toFixed(1)}%</td>
                      <td className="p-2.5">{r.tinggiAwan !== null ? `${r.tinggiAwan.toFixed(1)}%` : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tabel 2: Skill Wx & Gust */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-[#0f766e] text-white font-black text-xs uppercase tracking-wider">
              2. Analisis Skill Cuaca Signifikan (Presipitasi Sedang/Lebat) &amp; Wind Gust
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-center border-collapse">
                <thead className="bg-teal-50 text-teal-900 font-bold">
                  <tr>
                    <th className="p-2.5 text-left border-b">Forecaster</th>
                    <th className="p-2.5 border-b">TAF</th>
                    <th className="p-2.5 border-b">Obs</th>
                    <th className="p-2.5 border-b">Hit</th>
                    <th className="p-2.5 border-b">Miss</th>
                    <th className="p-2.5 border-b">False Alarm</th>
                    <th className="p-2.5 border-b">Correct Neg</th>
                    <th className="p-2.5 border-b">POD (%)</th>
                    <th className="p-2.5 border-b">FAR (%)</th>
                    <th className="p-2.5 border-b">Miss Gust</th>
                    <th className="p-2.5 text-left border-b">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recap.wxSkillSummary.map((r) => (
                    <tr key={r.forecaster} className="hover:bg-slate-50">
                      <td className="p-2.5 text-left font-bold text-[#182168]">{r.forecaster}</td>
                      <td className="p-2.5">{r.tafCount}</td>
                      <td className="p-2.5">{r.obsCount}</td>
                      <td className="p-2.5">{r.hit}</td>
                      <td className="p-2.5 font-bold text-red-600">{r.miss}</td>
                      <td className="p-2.5">{r.falseAlarm}</td>
                      <td className="p-2.5">{r.correctNegative}</td>
                      <td className="p-2.5 font-bold">{r.pod}%</td>
                      <td className="p-2.5 font-bold">{r.far}%</td>
                      <td className="p-2.5">{r.gustMiss}</td>
                      <td className="p-2.5 text-left">{r.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tabel 3: Change Group */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-[#4338ca] text-white font-black text-xs uppercase tracking-wider">
              3. Evaluasi Akurasi Berdasarkan Kelompok Perubahan (Change Group)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-center border-collapse">
                <thead className="bg-indigo-50 text-indigo-950 font-bold">
                  <tr>
                    <th className="p-2.5 text-left border-b">Change Group</th>
                    <th className="p-2.5 border-b">Jml Obs</th>
                    <th className="p-2.5 border-b">Akurasi Rata2</th>
                    <th className="p-2.5 border-b">Arah</th>
                    <th className="p-2.5 border-b">Kec</th>
                    <th className="p-2.5 border-b">Vis</th>
                    <th className="p-2.5 border-b">Wx</th>
                    <th className="p-2.5 border-b">Jml Awan</th>
                    <th className="p-2.5 border-b">Tgi Awan</th>
                    <th className="p-2.5 border-b">Total Salah</th>
                    <th className="p-2.5 border-b">Paling Sering Salah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recap.changeGroupSummary.map((r) => (
                    <tr key={r.group} className="hover:bg-slate-50">
                      <td className="p-2.5 text-left font-bold text-[#182168]">{r.group}</td>
                      <td className="p-2.5">{r.obsCount}</td>
                      <td className="p-2.5 font-black">{r.avgAccuracy}%</td>
                      <td className="p-2.5">{r.arah}%</td>
                      <td className="p-2.5">{r.kec}%</td>
                      <td className="p-2.5">{r.vis}%</td>
                      <td className="p-2.5">{r.wx}%</td>
                      <td className="p-2.5">{r.jmlAwan}%</td>
                      <td className="p-2.5">{r.tinggiAwan !== null ? `${r.tinggiAwan}%` : '-'}</td>
                      <td className="p-2.5">{r.totalSalah}</td>
                      <td className="p-2.5">{r.worstParam}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tabel 4: Blindspot 3 Jam UTC */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-[#b45309] text-white font-black text-xs uppercase tracking-wider">
              4. Analisis Titik Buta Waktu (Blindspot per Rentang 3 Jam UTC)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-center border-collapse">
                <thead className="bg-amber-50 text-amber-950 font-bold">
                  <tr>
                    <th className="p-2.5 text-left border-b">Rentang Waktu</th>
                    <th className="p-2.5 border-b">Obs</th>
                    <th className="p-2.5 border-b">Akurasi</th>
                    <th className="p-2.5 border-b">Arah</th>
                    <th className="p-2.5 border-b">Kec</th>
                    <th className="p-2.5 border-b">Vis</th>
                    <th className="p-2.5 border-b">Wx</th>
                    <th className="p-2.5 border-b">Jml Awan</th>
                    <th className="p-2.5 border-b">Tgi Awan</th>
                    <th className="p-2.5 border-b">Terlemah</th>
                    <th className="p-2.5 border-b">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recap.blindspotSummary.map((r) => (
                    <tr key={r.rangeLabel} className="hover:bg-slate-50">
                      <td className="p-2.5 text-left font-bold text-[#182168]">{r.rangeLabel}</td>
                      <td className="p-2.5">{r.obsCount}</td>
                      <td className="p-2.5 font-black">{r.avgAccuracy}%</td>
                      <td className="p-2.5">{r.arah}%</td>
                      <td className="p-2.5">{r.kec}%</td>
                      <td className="p-2.5">{r.vis}%</td>
                      <td className="p-2.5">{r.wx}%</td>
                      <td className="p-2.5">{r.jmlAwan}%</td>
                      <td className="p-2.5">{r.tinggiAwan !== null ? `${r.tinggiAwan}%` : '-'}</td>
                      <td className="p-2.5">{r.weakestParam}</td>
                      <td className="p-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            r.status.includes('TITIK BUTA')
                              ? 'bg-red-100 text-red-700'
                              : r.status === 'CUKUP'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tabel 5: Safety & Severity Log */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 bg-[#991b1b] text-white font-black text-xs uppercase tracking-wider flex items-center gap-2">
              <ShieldAlert size={15} />
              5. Log Temuan Kesalahan Kritis Operasional (Safety &amp; Severity Log)
            </div>
            {recap.criticalLogs.length === 0 ? (
              <div className="p-6 text-center text-xs font-semibold text-emerald-700 bg-emerald-50">
                Tidak ditemukan kesalahan kritis operasional pada periode ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-center border-collapse">
                  <thead className="bg-red-50 text-red-950 font-bold">
                    <tr>
                      <th className="p-2.5 border-b">ID TAF</th>
                      <th className="p-2.5 border-b">Tanggal</th>
                      <th className="p-2.5 border-b">Jam UTC</th>
                      <th className="p-2.5 border-b">Forecaster</th>
                      <th className="p-2.5 border-b">Severity</th>
                      <th className="p-2.5 text-left border-b">Kategori Temuan</th>
                      <th className="p-2.5 border-b">Prakiraan (TAF)</th>
                      <th className="p-2.5 border-b">Aktual (METAR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recap.criticalLogs.map((ev, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-2.5 font-mono text-[11px]">{ev.tafKey}</td>
                        <td className="p-2.5">{ev.tanggal}</td>
                        <td className="p-2.5">{ev.waktu}</td>
                        <td className="p-2.5 font-bold">{ev.forecaster}</td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              ev.severity === 'KRITIS' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {ev.severity}
                          </span>
                        </td>
                        <td className="p-2.5 text-left">{ev.kategori}</td>
                        <td className="p-2.5 font-mono">{ev.tafVal}</td>
                        <td className="p-2.5 font-mono">{ev.metarVal}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function RunningTafWarning({ warning, onCancel, onConfirm }) {
  return (
    <div className="fixed inset-0 z-[90] bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 bg-amber-50 border-b border-amber-200 flex items-start gap-3">
          <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display font-bold text-[#182168] text-sm">Ada TAF yang masih berjalan</h3>
            <p className="text-xs text-slate-600 mt-1">
              {warning.running.length} dari {warning.total} TAF tanggal {warning.date} belum genap 12 jam verifikasi.
              Nilainya di laporan masih sementara dan bisa berubah setelah METAR berikutnya masuk.
            </p>
          </div>
        </div>
        <ul className="px-5 py-3 space-y-1.5 max-h-52 overflow-y-auto">
          {warning.running.map((r) => (
            <li key={r.tafKey} className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#182168]">TAF {r.jam} UTC</span>
              <span className="text-slate-500 truncate">{r.forecaster}</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px] whitespace-nowrap">{r.statusLabel}</span>
            </li>
          ))}
        </ul>
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-white">
            Batal
          </button>
          <button type="button" onClick={onConfirm} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">
            <FileDown size={14} /> Tetap Cetak
          </button>
        </div>
      </div>
    </div>
  );
}

function RecapSummaryPanel({ summary, summarizing, disabled, periodLabel, onSummarize }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary.summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard tidak tersedia */
    }
  };
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-4 py-3 bg-[#182168] text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-black text-xs uppercase tracking-wider">
          <Sparkles size={15} className="text-[#FAC016]" /> Ringkasan Rekapitulasi
        </div>
        <button
          type="button"
          onClick={onSummarize}
          disabled={disabled || summarizing}
          title={disabled ? 'Belum ada data rekapitulasi' : 'Kirim data 5 tabel di bawah ke AI untuk diringkas'}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#FAC016] text-[#182168] text-xs font-bold hover:brightness-95 disabled:opacity-50"
        >
          {summarizing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
          {summarizing ? 'Membuat ringkasan...' : summary ? 'Buat Ulang Ringkasan' : 'Buat Ringkasan AI'}
        </button>
      </div>
      {!summary ? (
        <p className="p-4 text-xs text-slate-500">
          Tekan <b>Buat Ringkasan AI</b> untuk mengirim data 5 tabel rekapitulasi ({periodLabel}) ke AI.
          Bila AI tidak tersedia, sistem membuat ringkasan otomatis dari angka yang sama.
        </p>
      ) : (
        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                summary.source === 'ai' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {summary.source === 'ai' ? 'Dibuat AI' : 'Ringkasan sistem (AI tidak tersedia)'}
            </span>
            <span className="text-[11px] text-slate-500">Periode: {summary.period}</span>
            <button type="button" onClick={copy} className="ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-[#1A499A] hover:underline">
              <Copy size={12} /> {copied ? 'Tersalin' : 'Salin'}
            </button>
          </div>
          {summary.source !== 'ai' && summary.aiError && (
            <p className="text-[11px] text-amber-700">Alasan: {summary.aiError}</p>
          )}
          <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-line font-sans">{summary.summary}</div>
          {summary.source === 'ai' && (
            <p className="text-[10px] text-slate-400">Ringkasan AI dapat keliru; cocokkan dengan tabel di bawah sebelum dipakai.</p>
          )}
        </div>
      )}
    </div>
  );
}
