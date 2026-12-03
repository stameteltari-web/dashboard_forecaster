import React, { useMemo } from 'react';
import { Award, CheckCircle2, Clock, TrendingUp, Users, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import SupergraphicPattern from '../shared/SupergraphicPattern';

function generateDummyMetrics(name, index = 0) {
  const seed = name
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), index * 17);
  const totalProducts = 18 + (seed % 15);
  const qcPassRate = 88 + (seed % 12);
  const onTimeRate = 85 + ((seed * 3) % 15);
  const score = Math.round((qcPassRate + onTimeRate) / 2);
  return { totalProducts, qcPassRate, onTimeRate, score };
}

export default function ForecasterPerformanceCard() {
  const { user, isAuthenticated } = useAuth();
  const { forecasters } = useApp();

  const isAdmin = user?.role === 'admin';
  const accountName = user?.name || user?.username || '';

  const allForecasterRows = useMemo(() => {
    const names = forecasters.length > 0
      ? forecasters.map((f) => f.name)
      : ['Prakirawan A', 'Prakirawan B', 'Prakirawan C', 'Prakirawan D'];

    return names
      .map((name, idx) => ({
        name,
        ...generateDummyMetrics(name, idx),
      }))
      .sort((a, b) => b.score - a.score);
  }, [forecasters]);

  const personalStats = useMemo(() => {
    if (!accountName) return null;
    return {
      name: accountName,
      ...generateDummyMetrics(accountName, 1),
    };
  }, [accountName]);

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
          {isAdmin ? 'Performa Seluruh Prakirawan' : 'Performa Prakirawan'}
        </h3>
        <span className="relative z-10 text-[10px] font-black px-2 py-0.5 rounded-md bg-[#4D99D3]/15 text-[#1A499A] uppercase">
          Simulasi
        </span>
      </div>

      <div className="p-4">
        {!isAuthenticated || !user ? (
          <div className="py-4 text-center space-y-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#182168]/5 text-[#1A499A] flex items-center justify-center mx-auto">
              <Lock size={18} />
            </div>
            <p className="text-xs font-semibold text-slate-600">
              Masuk untuk melihat ringkasan performa sesuai akun Anda.
            </p>
            <Link
              to="/forecaster-login"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#182168] text-white text-[10px] font-black uppercase tracking-wider hover:bg-[#1A499A] transition-colors"
            >
              Login Forecaster
            </Link>
          </div>
        ) : isAdmin ? (
          <div className="space-y-2 max-h-[210px] overflow-y-auto custom-scrollbar pr-1">
            {allForecasterRows.map((row, idx) => (
              <div
                key={row.name}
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
                    <p className="text-xs font-bold text-[#182168] truncate">
                      {row.name}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {row.totalProducts} produk • QC {row.qcPassRate}%
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 ml-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-[#8DC341]/15 text-[#60A945]">
                    {row.score}%
                  </span>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Tepat waktu {row.onTimeRate}%
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between bg-[#182168] text-white rounded-xl px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-widest text-[#4D99D3] font-bold">
                  Akun Aktif
                </p>
                <p className="text-sm font-black truncate">{personalStats?.name}</p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-lg font-black text-[#FAC016]">
                  {personalStats?.score}%
                </span>
                <p className="text-[10px] text-white/70">Skor Bulan Ini</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-center">
                <TrendingUp size={14} className="text-[#1A499A] mx-auto mb-1" />
                <div className="text-sm font-black text-[#182168]">
                  {personalStats?.totalProducts}
                </div>
                <div className="text-[10px] font-bold text-slate-400 uppercase">
                  Produk
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-center">
                <CheckCircle2 size={14} className="text-[#60A945] mx-auto mb-1" />
                <div className="text-sm font-black text-[#60A945]">
                  {personalStats?.qcPassRate}%
                </div>
                <div className="text-[10px] font-bold text-slate-400 uppercase">
                  QC Pass
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-center">
                <Clock size={14} className="text-[#F36821] mx-auto mb-1" />
                <div className="text-sm font-black text-[#F36821]">
                  {personalStats?.onTimeRate}%
                </div>
                <div className="text-[10px] font-bold text-slate-400 uppercase">
                  Tepat Waktu
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
