import React from 'react';
import WeatherPills from '../mingguan/WeatherPills';
import CloudCodeBuilder from './CloudCodeBuilder';
import { BANDARA_PERIODS } from '../../utils/bandaraHelpers';

const COLOR_MAP = {
  emerald: {
    bar: 'bg-[#60A945]',
    text: 'text-[#60A945]',
    light: 'bg-[#8DC341]/10',
    border: 'border-[#60A945]/30',
  },
  amber: {
    bar: 'bg-[#FAC016]',
    text: 'text-[#7F4924]',
    light: 'bg-[#FAC016]/15',
    border: 'border-[#FAC016]/50',
  },
  indigo: {
    bar: 'bg-[#1A499A]',
    text: 'text-[#1A499A]',
    light: 'bg-[#4D99D3]/10',
    border: 'border-[#4D99D3]/40',
  },
  purple: {
    bar: 'bg-[#182168]',
    text: 'text-[#182168]',
    light: 'bg-[#182168]/5',
    border: 'border-[#182168]/25',
  },
};

const inputCls =
  'w-full bg-[#F5F7FA] border border-[#E6E7E8] p-2 rounded-xl focus:border-blue-400 outline-none text-xs font-bold transition disabled:opacity-50 disabled:cursor-not-allowed';

const syncBtnCls =
  'text-[11px] font-semibold text-[#1A499A] hover:text-[#182168] hover:underline disabled:opacity-40 disabled:no-underline';

export default function PeriodCard({ config, data, onChange, onPillLogic, disabled, onCopyTo, onSyncSection }) {
  const c = COLOR_MAP[config.color] || COLOR_MAP.emerald;

  const set = (field, val) => {
    if (!disabled) onChange(config.id, field, val);
  };

  return (
    <div className={`bg-white rounded-2xl border border-[#E6E7E8] shadow-sm relative overflow-hidden group hover:shadow-lg transition-all duration-300 ${disabled ? 'opacity-80 grayscale-[30%]' : ''}`}>
      {/* Colour bar */}
      <div className={`absolute top-0 left-0 w-1.5 h-full ${c.bar}`} />

      {/* Header */}
      <div className="flex justify-between items-center px-6 pt-5 pb-3">
        <h3 className={`font-display font-bold uppercase text-xs tracking-wide flex items-center gap-2 ${c.text}`}>
          <i className={`fas ${config.icon || 'fa-clock'}`} /> {config.label}
        </h3>
        {onCopyTo && !disabled && (
          <select
            value=""
            onChange={e => { if (e.target.value) onCopyTo(config.id, e.target.value === 'all' ? null : [e.target.value]); }}
            className="text-[11px] font-semibold text-[#1A499A] bg-[#F5F7FA] border border-[#E6E7E8] rounded-lg px-2 py-1 outline-none cursor-pointer hover:border-[#4D99D3]"
            aria-label={`Salin isian ${config.label} ke periode lain`}
            title="Salin seluruh isian periode ini ke periode lain"
          >
            <option value="">⧉ Salin ke…</option>
            {BANDARA_PERIODS.filter(p => p.id !== config.id).map(p => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
            <option value="all">Semua periode lain</option>
          </select>
        )}
      </div>

      {/* Body */}
      <div className="px-6 pb-5 space-y-5 relative z-10">
        
        {/* Row 1: Suhu + Visibility */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-display font-semibold text-slate-600 mb-1 ml-1">Suhu (°C)</label>
            <div className="flex gap-2">
              <input type="number" placeholder="Min" value={data.suhu_min} disabled={disabled}
                onChange={e => set('suhu_min', e.target.value)} className={inputCls} />
              <input type="number" placeholder="Max" value={data.suhu_max} disabled={disabled}
                onChange={e => set('suhu_max', e.target.value)} className={inputCls} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-display font-semibold text-slate-600 mb-1 ml-1">Visibility</label>
            <div className="flex gap-1 items-center">
              <input type="number" placeholder="Min" value={data.vis_val} disabled={disabled}
                onChange={e => set('vis_val', e.target.value)} className={`${inputCls} flex-1 min-w-0`} />
              <span className="text-slate-400 text-xs">–</span>
              <input type="number" placeholder="Max" title="Kosongkan bila nilai tunggal" value={data.vis_max ?? ''} disabled={disabled}
                onChange={e => set('vis_max', e.target.value)} className={`${inputCls} flex-1 min-w-0`} />
              <select value={data.vis_unit} onChange={e => set('vis_unit', e.target.value)} disabled={disabled}
                className="w-16 bg-[#F5F7FA] border border-[#E6E7E8] p-2 rounded-xl outline-none text-xs font-bold disabled:opacity-50">
                <option value="Km">Km</option>
                <option value="m">m</option>
              </select>
            </div>
          </div>
        </div>

        {/* Row 2: Cuaca (PILLS) */}
        <div>
          <label className="block text-xs font-display font-semibold text-slate-600 flex items-center gap-1.5 mb-2 ml-1">
            <i className="fas fa-cloud text-blue-400"></i> Kondisi Cuaca Umum
          </label>
          <WeatherPills 
            selectedA={data.genA} 
            selectedB={data.genB}
            onChange={(val) => onPillLogic(config.id, 'gen', val)}
            disabled={disabled}
            isRain={false}
          />
        </div>

        {/* Row 3: Angin + Arah */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1 ml-1">
              <label className="block text-xs font-display font-semibold text-slate-600">Angin (Kt)</label>
              {onSyncSection && !disabled && (
                <button type="button" className={syncBtnCls} onClick={() => onSyncSection(config.id, 'angin')}
                  title="Samakan angin & arah periode ini ke semua periode">≡ Samakan angin & arah</button>
              )}
            </div>
            <div className="flex gap-2">
              <input type="number" placeholder="Min" value={data.angin_min} disabled={disabled}
                onChange={e => set('angin_min', e.target.value)} className={inputCls} />
              <input type="number" placeholder="Max" value={data.angin_max} disabled={disabled}
                onChange={e => set('angin_max', e.target.value)} className={inputCls} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-display font-semibold text-slate-600 mb-1 ml-1">Arah (°)</label>
            <div className="flex gap-2">
              <input type="number" placeholder="Min" value={data.arah_min} disabled={disabled}
                onChange={e => set('arah_min', e.target.value)} className={inputCls} />
              <input type="number" placeholder="Max" value={data.arah_max} disabled={disabled}
                onChange={e => set('arah_max', e.target.value)} className={inputCls} />
            </div>
          </div>
        </div>

        {/* Row 4: Awan */}
        <div>
          <div className="flex items-center justify-between mb-1 ml-1">
            <label className="block text-xs font-display font-semibold text-slate-600">Kondisi Awan</label>
            {onSyncSection && !disabled && (
              <button type="button" className={syncBtnCls} onClick={() => onSyncSection(config.id, 'awan')}
                title="Samakan kondisi awan periode ini ke semua periode">≡ Samakan awan</button>
            )}
          </div>
          <input type="text" placeholder="Contoh: FEW 1800 FT - SCT 1700 FT" value={data.awan} disabled={disabled}
            onChange={e => set('awan', e.target.value)} className={inputCls} />
          <CloudCodeBuilder value={data.awan} onChange={val => set('awan', val)} disabled={disabled} />
        </div>

        {/* Row 5: Potensi Hujan (PILLS & Checkboxes) */}
        <div className={`p-4 rounded-2xl border-2 transition-colors ${data.rainOn ? `${c.light} ${c.border}` : 'bg-slate-50/50 border-dashed border-[#E6E7E8]'}`}>
          <div className="flex items-center justify-between mb-3">
             <label className="text-xs font-display font-semibold text-slate-600 flex items-center gap-2 cursor-pointer group">
              <input type="checkbox" checked={data.rainOn || false} disabled={disabled}
                onChange={e => set('rainOn', e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 disabled:opacity-50" />
               <span className="group-hover:text-blue-600 transition">Ada Potensi Hujan?</span>
             </label>
             {data.rainOn && <span className="animate-pulse w-2 h-2 bg-[#60A945] rounded-full shadow-[0_0_5px_rgba(16,185,129,0.5)]"></span>}
          </div>

          <div className={`transition-all duration-300 overflow-hidden ${data.rainOn ? 'max-h-96 opacity-100 mt-2' : 'max-h-0 opacity-0 pointer-events-none'}`}>
            <WeatherPills 
              selectedA={data.rainA} 
              selectedB={data.rainB}
              onChange={(val) => onPillLogic(config.id, 'rain', val)}
              disabled={disabled}
              isRain={true}
            />
            
            <div className="flex gap-4 mt-4">
              <label className={`flex-1 flex items-center justify-center gap-2 py-2.5 bg-white border rounded-xl cursor-pointer transition-all ${data.petir ? 'border-amber-400 bg-amber-50 shadow-sm' : 'border-[#E6E7E8] hover:bg-[#F5F7FA]'} ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
                <input type="checkbox" checked={data.petir} disabled={disabled}
                  onChange={e => set('petir', e.target.checked)} className="w-3.5 h-3.5 rounded accent-amber-500" />
                <span className={`text-xs font-bold uppercase tracking-wide ${data.petir ? 'text-amber-700' : 'text-slate-500'}`}>
                  <i className="fas fa-bolt mr-1 text-amber-500"></i> Petir
                </span>
              </label>
              
              <label className={`flex-1 flex items-center justify-center gap-2 py-2.5 bg-white border rounded-xl cursor-pointer transition-all ${data.angin ? 'border-[#4D99D3] bg-[#1A499A]/5 shadow-sm' : 'border-[#E6E7E8] hover:bg-[#F5F7FA]'} ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
                <input type="checkbox" checked={data.angin} disabled={disabled}
                  onChange={e => set('angin', e.target.checked)} className="w-3.5 h-3.5 rounded accent-[#1A499A]" />
                <span className={`text-xs font-bold uppercase tracking-wide ${data.angin ? 'text-[#182168]' : 'text-slate-500'}`}>
                  <i className="fas fa-wind mr-1 text-[#1A499A]"></i> Angin K.
                </span>
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
