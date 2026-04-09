import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';

export default function SOPCard() {
  const { sop, forecasters } = useApp();
  const [activeShift, setActiveShift] = useState('');
  const [selectedForecaster, setSelectedForecaster] = useState('');
  const [checklist, setChecklist] = useState({});

  // Auto-determine shift based on current WITA time
  useEffect(() => {
    if (!sop || !sop.content) return;
    
    // Simple shift logic based on current hour in WITA (UTC+8)
    const now = new Date();
    const witaHour = new Date(now.getTime() + (8 * 60 * 60 * 1000)).getUTCHours();
    
    let currentShift = '';
    if (witaHour >= 7 && witaHour < 19) {
      currentShift = 'pagi';
    } else {
      currentShift = 'malam';
    }
    
    setActiveShift(currentShift);
    
    // Load local storage checklist if exists
    try {
      const saved = localStorage.getItem('forecaster_checklist');
      if (saved) {
        setChecklist(JSON.parse(saved));
      }
    } catch (e) {
      console.warn('Could not load checklist from storage');
    }
  }, [sop]);

  const handleToggleCheck = (index) => {
    const key = `${activeShift}_${index}`;
    const newVal = !checklist[key];
    const updated = { ...checklist, [key]: newVal };
    setChecklist(updated);
    
    try {
      localStorage.setItem('forecaster_checklist', JSON.stringify(updated));
    } catch (e) {
      // ignore
    }
  };

  const activePoints = activeShift && sop?.content ? (sop.content[activeShift] || []) : [];

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm h-full flex flex-col">
      <div className="flex justify-between items-start border-b border-slate-100 pb-3 mb-4">
        <div>
          <h3 className="text-[10px] font-black text-slate-800 uppercase tracking-widest flex items-center gap-2">
            <i className="fas fa-clipboard-check text-blue-500"></i> Standar Operasional Prosedur
          </h3>
          <p className="text-[9px] text-slate-400 mt-0.5">Checklist tugas sesuai shift jaga</p>
        </div>
        <div className={`px-3 py-1 rounded-full text-[9px] font-bold uppercase tracking-wider border ${
          activeShift === 'pagi' 
            ? 'bg-amber-50 text-amber-600 border-amber-200' 
            : 'bg-indigo-50 text-indigo-600 border-indigo-200'
        }`}>
          SHIFT {activeShift}
        </div>
      </div>

      <div className="mb-4">
        <select 
          value={selectedForecaster}
          onChange={(e) => setSelectedForecaster(e.target.value)}
          className="w-full bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 p-2.5 rounded-xl outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition"
        >
          <option value="" disabled>Pilih Nama Petugas Jaga...</option>
          {forecasters.map(f => (
            <option key={f.name} value={f.name}>{f.name}</option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-2">
        {(!sop || activePoints.length === 0) ? (
          <div className="h-full flex items-center justify-center text-[10px] text-slate-400 italic">
            Titik SOP belum dikonfigurasi.
          </div>
        ) : (
          activePoints.map((point, idx) => {
            const key = `${activeShift}_${idx}`;
            const isChecked = !!checklist[key];
            return (
              <label 
                key={idx} 
                className={`flex items-start gap-3 p-2.5 rounded-xl border cursor-pointer transition select-none ${
                  isChecked 
                    ? 'bg-blue-50/50 border-blue-200' 
                    : 'bg-white border-slate-100 hover:border-slate-300'
                }`}
              >
                <input 
                  type="checkbox" 
                  checked={isChecked}
                  onChange={() => handleToggleCheck(idx)}
                  className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                />
                <span className={`text-[10px] leading-relaxed transition ${
                  isChecked ? 'text-slate-500 line-through' : 'text-slate-700 font-medium'
                }`}>
                  {point}
                </span>
              </label>
            );
          })
        )}
      </div>
      
      {activePoints.length > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-100 text-[9px] text-slate-400 text-center font-medium">
          Progress: {activePoints.filter((_, i) => checklist[`${activeShift}_${i}`]).length} / {activePoints.length} Selesai
        </div>
      )}
    </div>
  );
}
