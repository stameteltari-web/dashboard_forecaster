import React from 'react';
import WeatherPills from './WeatherPills';

export default function IslandWeatherCard({ 
  islandId, 
  labels, 
  data, 
  onChange, 
  onPillLogic,
  disabled,
  singlePeriod = null
}) {
  // data shape: { p1: { genA, genB, rainOn, rainA, rainB, petir, angin }, p2: { ... } }

  const renderPeriod = (periodId, label) => {
    const pData = data[periodId] || {};
    
    return (
      <div className="flex-1 bg-white p-5 rounded-2xl border border-slate-100 shadow-sm relative overflow-hidden group hover:border-blue-200 transition-colors">
        <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-slate-100 to-transparent rounded-bl-[100px] -z-10 group-hover:from-blue-50 transition-colors" />
        
        <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest mb-1 flex justify-between items-center bg-slate-50 p-2.5 rounded-xl border border-slate-100">
          <span>{periodId === 'p1' ? 'Periode I' : 'Periode II'}</span>
          <span className="text-[9px] text-blue-600 font-bold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
            {label}
          </span>
        </h3>

        {/* General Weather */}
        <div className="mt-5 space-y-2 relative z-10">
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
            <i className="fas fa-cloud text-blue-400"></i> Kondisi Cuaca Umum
          </label>
          <WeatherPills 
            selectedA={pData.genA} 
            selectedB={pData.genB}
            onChange={(val) => onPillLogic(periodId, 'gen', val)}
            disabled={disabled}
            isRain={false}
          />
        </div>

        {/* Rain Toggle & Pills */}
        <div className="mt-6  p-4 bg-slate-50 rounded-xl border border-slate-100 relative z-10">
          <div className="flex items-center justify-between mb-3">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5 cursor-pointer">
              <input 
                type="checkbox" 
                checked={pData.rainOn || false}
                onChange={(e) => onChange(periodId, 'rainOn', e.target.checked)}
                disabled={disabled}
                className="w-3.5 h-3.5 rounded accent-emerald-500 cursor-pointer disabled:opacity-50"
              />
              <i className="fas fa-cloud-showers-heavy text-emerald-500"></i> Potensi Hujan
            </label>
            {pData.rainOn && (
              <span className="animate-pulse w-2 h-2 bg-emerald-500 rounded-full shadow-[0_0_5px_rgba(16,185,129,0.5)]"></span>
            )}
          </div>
          
          <div className={`transition-all duration-300 overflow-hidden ${pData.rainOn ? 'max-h-40 opacity-100' : 'max-h-0 opacity-0'}`}>
            <WeatherPills 
              selectedA={pData.rainA} 
              selectedB={pData.rainB}
              onChange={(val) => onPillLogic(periodId, 'rain', val)}
              disabled={disabled}
              isRain={true}
            />
          </div>
        </div>

        {/* Petir & Angin Checkboxes */}
        {pData.rainOn && (
          <div className="mt-6 flex flex-wrap gap-3 relative z-10">
            <label className={`flex-1 flex items-center justify-center gap-2 py-3 bg-slate-50 border rounded-xl cursor-pointer transition-all ${pData.petir ? 'border-amber-400 bg-amber-50 shadow-sm' : 'border-slate-100 hover:bg-slate-100'} ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
              <input 
                type="checkbox" 
                checked={pData.petir || false}
                onChange={(e) => onChange(periodId, 'petir', e.target.checked)}
                disabled={disabled}
                className="w-3.5 h-3.5 rounded accent-amber-500"
              />
              <span className={`text-[10px] font-bold uppercase tracking-wider ${pData.petir ? 'text-amber-700' : 'text-slate-500'}`}>
                <i className="fas fa-bolt mr-1 text-amber-500"></i> Petir
              </span>
            </label>
            <label className={`flex-1 flex items-center justify-center gap-2 py-3 bg-slate-50 border rounded-xl cursor-pointer transition-all ${pData.angin ? 'border-indigo-400 bg-indigo-50 shadow-sm' : 'border-slate-100 hover:bg-slate-100'} ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
              <input 
                type="checkbox" 
                checked={pData.angin || false}
                onChange={(e) => onChange(periodId, 'angin', e.target.checked)}
                disabled={disabled}
                className="w-3.5 h-3.5 rounded accent-indigo-500"
              />
              <span className={`text-[10px] font-bold uppercase tracking-wider ${pData.angin ? 'text-indigo-700' : 'text-slate-500'}`}>
                <i className="fas fa-wind mr-1 text-indigo-500"></i> Angin K.
              </span>
            </label>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 animate-fade-in-up">
      {(!singlePeriod || singlePeriod === 'p1') && renderPeriod('p1', labels ? labels.p1.label : '--')}
      {(!singlePeriod || singlePeriod === 'p2') && renderPeriod('p2', labels ? labels.p2.label : '--')}
    </div>
  );
}
