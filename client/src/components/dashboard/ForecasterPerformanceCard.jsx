import React, { useEffect, useState, useMemo } from 'react';
import { Award, CheckCircle2, TrendingUp, Users, Lock, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import SupergraphicPattern from '../shared/SupergraphicPattern';
import api from '../../api/client';

export default function ForecasterPerformanceCard() {
  const { user, isAuthenticated } = useAuth();
  const [summaryRows, setSummaryRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const isAdmin = user?.role === 'admin' || user?.role === 'superadmin';
  const accountName = user?.display_name || user?.name || user?.username || '';
  const currentMonth = new Date().toISOString().slice(0, 7);
  const currentYear = currentMonth.slice(0, 4);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    setLoading(true);
    api
      .getTafPerformance({ year: currentYear, month: currentMonth })
      .then((res) => {
        if (!cancelled) {
          setSummaryRows(res.forecasterSummary || []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, currentYear, currentMonth]);

  const sortedRows = useMemo(() => {
    return [...summaryRows].sort((a, b) => b.akurasiTaf - a.akurasiTaf);
  }, [summaryRows]);

  const personalStats = useMemo(() => {
    if (!accountName) return null;
    return sortedRows.find((r) => r.forecaster.toLowerCase().trim() === accountName.toLowerCase().trim()) || null;
  }, [sortedRows, accountName]);

  return (
    <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden flex flex-col">
      <div className="relative px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-[#182168]/[0.03] overflow-hidden">
        <SupergraphicPattern position="top-right" size="xs" variant="light" opacity={0.05} />
        <h3 className="relative z-10 text-[15px] font-black text-[#182168] uppercase tracking-widest flex items-center gap-2">
          {isAdmin ? (
            <Users size={15} className="text-[#1A499A]" />
          ) : (
            <Award size={15} className="text-[#FAC016]" />
          )}
          {isAdmin ? 'Performa Verifikasi TAF' : 'Performa TAF Saya'}
        </h3>
        <Link
          to="/performa"
          className="relative z-10 inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-md bg-[#4D99D3]/15 text-[#1A499A] uppercase hover:bg-[#4D99D3]/25"
        >
          Detail <ArrowRight size={11} />
        </Link>
      </div>

      <div className="p-4">
        {!isAuthenticated || !user ? (
          <div className="py-4 text-center space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#182168]/5 text-[#1A499A] flex items-center justify-center mx-auto">
              <Lock size={18} />
            </div>
            <p className="text-xs font-semibold text-slate-600">
              Masuk untuk melihat ringkasan performa verifikasi TAF Anda.
            </p>
            <Link
              to="/forecaster-login"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#182168] text-white text-[10px] font-black uppercase tracking-wider hover:bg-[#1A499A] transition-colors"
            >
              Login Forecaster
            </Link>
          </div>
        ) : loading ? (
          <div className="py-6 text-center text-xs text-slate-400 font-semibold">Memuat performa TAF...</div>
        ) : isAdmin ? (
          sortedRows.length === 0 ? (
            <div className="py-5 text-center text-xs text-slate-400 font-semibold">
              Belum ada hasil verifikasi TAF bulan ini.
            </div>
          ) : (
            <div className="space-y-2 max-h-[210px] overflow-y-auto custom-scrollbar pr-1">
              {sortedRows.map((row, idx) => (
                <div
                  key={row.forecaster}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/80 border border-slate-100 hover:border-[#4D99D3]/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg text-[10px] font-black flex items-center justify-center shrink-0 ${
                        idx === 0
                          ? 'bg-[#FAC016] text-[#182168]'
                          : 'bg-[#182168]/10 text-[#182168]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#182168] truncate">{row.forecaster}</p>
                      <p className="text-[10px] text-slate-500">
                        {row.tafCount} TAF • Salah: {row.totalErrors}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#8DC341]/15 text-[#60A945]">
                      {row.akurasiTaf.toFixed(1)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between bg-[#182168] text-white rounded-xl px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-widest text-[#4D99D3] font-bold">
                  Akun Aktif
                </p>
                <p className="text-sm font-black truncate">{accountName}</p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-lg font-black text-[#FAC016]">
                  {personalStats ? `${personalStats.akurasiTaf.toFixed(1)}%` : '-'}
                </span>
                <p className="text-[10px] text-white/70">Akurasi TAF Bulan Ini</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-center">
                <TrendingUp size={14} className="text-[#1A499A] mx-auto mb-1" />
                <div className="text-sm font-black text-[#182168]">
                  {personalStats ? personalStats.tafCount : 0}
                </div>
                <div className="text-[10px] font-bold text-slate-400 uppercase">TAF</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-center">
                <CheckCircle2 size={14} className="text-[#60A945] mx-auto mb-1" />
                <div className="text-sm font-black text-[#60A945]">
                  {personalStats ? `${personalStats.wx.toFixed(0)}%` : '-'}
                </div>
                <div className="text-[10px] font-bold text-slate-400 uppercase">Akurasi Wx</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-center">
                <Award size={14} className="text-[#F36821] mx-auto mb-1" />
                <div className="text-sm font-black text-[#F36821]">
                  {personalStats ? `${personalStats.vis.toFixed(0)}%` : '-'}
                </div>
                <div className="text-[10px] font-bold text-slate-400 uppercase">Visibilitas</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
