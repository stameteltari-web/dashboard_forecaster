import React from 'react';
import { useApp } from '../../context/AppContext';
import SupergraphicPattern from './SupergraphicPattern';

/**
 * Shared form header for all weather product pages.
 * Renders: Date input, Forecaster selector, Start Work button, Lock status.
 */
export default function FormHeader({
  dateLabel = 'Tanggal',
  date,
  onDateChange,
  forecaster,
  onForecasterChange,
  onStartWork,
  isLocked,
  startLabel,
  compact = false,
}) {
  const { forecasters } = useApp();

  return (
    <div className={`relative bg-white rounded-2xl border border-[#E6E7E8] shadow-sm grid grid-cols-1 md:grid-cols-3 overflow-hidden ${
      compact ? 'p-3.5 mb-3 gap-3 items-end' : 'p-5 mb-6 gap-6'
    }`}>
      <SupergraphicPattern position="top-right" size="xs" variant="light" opacity={0.04} />

      <div className="relative z-10">
        <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">
          {dateLabel}
        </label>
        <input
          type="date"
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
          className={`w-full border-2 border-[#E6E7E8] rounded-xl focus:border-[#1A499A] outline-none font-bold text-[#182168] disabled:opacity-60 disabled:cursor-not-allowed transition bg-white ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'p-2.5'
          }`}
        />
      </div>

      <div className="relative z-10">
        <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">
          Forecaster On Duty
        </label>
        <select
          value={forecaster}
          onChange={(e) => onForecasterChange(e.target.value)}
          className={`w-full border-2 border-[#E6E7E8] rounded-xl focus:border-[#1A499A] outline-none font-bold text-[#182168] disabled:opacity-60 disabled:cursor-not-allowed transition bg-white ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'p-2.5 text-sm'
          }`}
        >
          <option value="" disabled>Pilih Nama...</option>
          {forecasters.map((f) => (
            <option key={f.name} value={f.name}>{f.name}</option>
          ))}
        </select>
      </div>

      <div className={`relative z-10 flex gap-2 ${compact ? 'flex-row items-stretch' : 'flex-col'}`}>
        <button
          type="button"
          onClick={onStartWork}
          className={`bg-[#182168] text-white font-black rounded-xl uppercase text-[10px] shadow-md hover:bg-[#1A499A] transition active:scale-[0.98] flex items-center justify-center ${
            compact ? 'flex-1 py-2 px-3' : 'w-full py-2.5'
          }`}
        >
          <i className="fas fa-play mr-1.5 text-[#FAC016]" />
          {startLabel || (isLocked ? 'Mulai Kerja' : 'Ganti Data')}
        </button>
        <div
          className={`rounded-xl text-[10px] font-bold border flex items-center justify-center gap-1.5 uppercase tracking-tighter transition-colors ${
            compact ? 'flex-1 py-2 px-3' : 'p-1.5'
          } ${
            isLocked
              ? 'bg-[#E6E7E8]/60 text-slate-500 border-[#E6E7E8]'
              : 'bg-[#8DC341]/15 text-[#60A945] border-[#60A945]/30'
          }`}
        >
          <i className={`fas fa-${isLocked ? 'lock' : 'unlock'}`} />
          {isLocked ? 'Form Terkunci' : 'Form Terbuka'}
        </div>
      </div>
    </div>
  );
}
