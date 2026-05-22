import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { FileText } from 'lucide-react';

export default function SOPCard() {
  const { sop, forecasters } = useApp();
  const [activeShift, setActiveShift] = useState('');
  const [selectedForecaster, setSelectedForecaster] = useState('');
  const [checklist, setChecklist] = useState({});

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
  const completedCount = activePoints.filter((_, i) => checklist[`${activeShift}_${i}`]).length;
  const progressPercent = activePoints.length > 0 ? Math.round((completedCount / activePoints.length) * 100) : 0;

  return (
    <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[400px]">
      <div className={`p-6 border-b border-slate-100 flex items-center justify-between ${activeShift === 'pagi' ? 'bg-amber-50/40' : 'bg-blue-50/40'}`}>
         <h3 className={`text-[11px] font-black uppercase tracking-widest flex items-center gap-2 ${activeShift === 'pagi' ? 'text-amber-800' : 'text-blue-800'}`}>
           <FileText size={16} className={activeShift === 'pagi' ? 'text-amber-600' : 'text-blue-600'} /> Checklist {activeShift}
         </h3>
         <div className={`text-[10px] font-black bg-white px-3 py-1 rounded-lg border ${activeShift === 'pagi' ? 'text-amber-700 border-amber-100' : 'text-blue-700 border-blue-100'}`}>
            {progressPercent}% SELESAI
         </div>
      </div>
      
      <div className="px-6 pt-4">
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

      <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
         {(!sop || activePoints.length === 0) ? (
            <div className="h-full flex items-center justify-center text-[10px] text-slate-400 italic font-bold">
              Titik SOP belum dikonfigurasi.
            </div>
         ) : (
            activePoints.map((point, idx) => {
              const isChecked = !!checklist[`${activeShift}_${idx}`];
              return (
                <label 
                  key={idx} 
                  className="flex items-center gap-4 p-3 hover:bg-slate-50 rounded-2xl transition-all cursor-pointer group border border-transparent hover:border-slate-100"
                >
                  <input 
                    type="checkbox" 
                    checked={isChecked}
                    onChange={() => handleToggleCheck(idx)}
                    className="w-5 h-5 rounded-lg border-slate-300 text-blue-600 focus:ring-blue-500 transition-all cursor-pointer" 
                  />
                  <span className={`text-[11px] font-black uppercase tracking-tight transition-all ${isChecked ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                    {point}
                  </span>
                </label>
              );
            })
         )}
      </div>
      
      <div className="p-5 bg-slate-50 border-t border-slate-100 flex items-center justify-center italic text-[10px] text-slate-400 font-bold uppercase tracking-widest">
        Pastikan SOP Selesai sebelum shift berakhir
      </div>
    </div>
  );
}
