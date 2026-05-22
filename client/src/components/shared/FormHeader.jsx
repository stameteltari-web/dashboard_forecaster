import React from 'react';
import { useApp } from '../../context/AppContext';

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
}) {
  const { forecasters } = useApp();

  return (
    <div className="bg-white p-5 rounded-2xl border shadow-sm mb-6 grid grid-cols-1 md:grid-cols-3 gap-6">
      <div>
        <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">
          {dateLabel}
        </label>
        <input
          type="date"
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
          className="w-full border-2 border-slate-100 p-2.5 rounded-xl focus:border-blue-600 outline-none font-bold text-slate-700 disabled:opacity-60 disabled:cursor-not-allowed transition"
        />
      </div>

      <div>
        <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">
          Forecaster On Duty
        </label>
        <select
          value={forecaster}
          onChange={(e) => onForecasterChange(e.target.value)}
          className="w-full border-2 border-slate-100 p-2.5 rounded-xl outline-none text-sm font-bold text-slate-700 disabled:opacity-60 disabled:cursor-not-allowed transition"
        >
          <option value="" disabled>Pilih Nama...</option>
          {forecasters.map((f) => (
            <option key={f.name} value={f.name}>{f.name}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onStartWork}
          className="w-full bg-blue-600 text-white font-black py-2.5 rounded-xl uppercase text-[10px] shadow-md hover:bg-blue-700 transition active:scale-[0.98]"
        >
          <i className="fas fa-play mr-2" />
          {startLabel || (isLocked ? 'Mulai Kerja' : 'Ganti Data')}
        </button>
        <div className={`p-1.5 rounded-xl text-[9px] font-bold border flex items-center justify-center gap-2 uppercase tracking-tighter transition-colors ${
          isLocked
            ? 'bg-slate-100 text-slate-400 border-slate-200'
            : 'bg-emerald-50 text-emerald-600 border-emerald-200'
        }`}>
          <i className={`fas fa-${isLocked ? 'lock' : 'unlock'}`} />
          {isLocked ? 'Form Terkunci' : 'Form Terbuka'}
        </div>
      </div>
    </div>
  );
}
