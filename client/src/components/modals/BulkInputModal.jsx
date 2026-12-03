import React, { useState, useEffect } from 'react';
import { allKabupaten } from '../../utils/wilayahHelpers';

const CATEGORIES = [
  { id: 'waspada', label: 'WASPADA', color: 'yellow', keywords: ['waspada', 'sedang-lebat', 'sedang hingga lebat'] },
  { id: 'siaga', label: 'SIAGA', color: 'orange', keywords: ['siaga', 'lebat-sangat lebat', 'lebat hingga sangat lebat'] },
  { id: 'awas', label: 'AWAS', color: 'red', keywords: ['awas', 'ekstrem', 'sangat lebat-ekstrem'] },
  { id: 'angin', label: 'ANGIN KENCANG', color: 'indigo', keywords: ['angin kencang', 'angin'] },
];

export default function BulkInputModal({ isOpen, onClose, onApply, activeDay: defaultDay }) {
  const [texts, setTexts] = useState({ 1: '', 2: '', 3: '' });
  const [previews, setPreviews] = useState({ 1: null, 2: null, 3: null });
  const [activeTab, setActiveTab] = useState(1);
  const [isProcessing, setIsProcessing] = useState(false);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setTexts({ 1: '', 2: '', 3: '' });
      setPreviews({ 1: null, 2: null, 3: null });
      setActiveTab(defaultDay || 1);
      setIsProcessing(false);
    }
  }, [isOpen, defaultDay]);

  if (!isOpen) return null;

  const handleClearTab = (day) => {
    setTexts(prev => ({ ...prev, [day]: '' }));
    setPreviews(prev => ({ ...prev, [day]: null }));
  };

  const processText = (text) => {
    if (!text.trim()) return null;
    
    // Replace newlines with spaces as requested
    const normalizedText = text.replace(/\n/g, ' ').toLowerCase();
    const state = {
      waspada: [],
      siaga: [],
      awas: [],
      angin: []
    };

    // Find all mentions of each kabupaten
    const matches = [];
    allKabupaten.forEach(kab => {
      const coreName = kab.toLowerCase()
        .replace('kabupaten ', '')
        .replace('kota ', '')
        .trim();
      
      let index = normalizedText.indexOf(kab.toLowerCase());
      if (index === -1) {
        index = normalizedText.indexOf(coreName);
      }

      if (index !== -1) {
        matches.push({ kab, index });
      }
    });

    matches.sort((a, b) => a.index - b.index);

    const catPositions = [];
    CATEGORIES.forEach(cat => {
      cat.keywords.forEach(keyword => {
        let pos = normalizedText.indexOf(keyword);
        while (pos !== -1) {
          catPositions.push({ id: cat.id, index: pos });
          pos = normalizedText.indexOf(keyword, pos + 1);
        }
      });
    });
    catPositions.sort((a, b) => a.index - b.index);

    matches.forEach(match => {
      const precedingCat = [...catPositions]
        .reverse()
        .find(cp => cp.index < match.index);
      
      const targetCatId = precedingCat ? precedingCat.id : 'waspada';
      if (!state[targetCatId].includes(match.kab)) {
        state[targetCatId].push(match.kab);
      }
    });

    return state;
  };

  const handleProcess = () => {
    const newPreviews = {};
    Object.keys(texts).forEach(day => {
      newPreviews[day] = processText(texts[day]);
    });
    setPreviews(newPreviews);
    setIsProcessing(true);
  };

  const handleConfirm = () => {
    // Only apply days that were actually processed/have text
    const payload = {};
    Object.keys(previews).forEach(day => {
      if (previews[day]) {
        payload[day] = previews[day];
      }
    });
    
    if (Object.keys(payload).length > 0) {
      onApply(payload);
      onClose();
    }
  };

  const hasAnyText = Object.values(texts).some(t => t.trim().length > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <style>{`
        @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes scale-in { from { opacity: 0; transform: scale(0.95); } to { opacity: 1; transform: scale(1); } }
        .animate-fade-in { animation: fade-in 0.3s ease-out forwards; }
        .animate-scale-in { animation: scale-in 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      `}</style>
      
      <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl overflow-hidden border border-white/20 animate-scale-in">
        <div className="bg-linear-to-r from-slate-800 to-slate-900 p-6 flex justify-between items-center">
          <div>
            <h2 className="text-white font-black text-lg tracking-tight flex items-center gap-2">
              <i className="fas fa-magic text-blue-400" />
              Smart 3-Day Bulk Input
            </h2>
            <p className="text-slate-400 text-[10px] uppercase font-bold tracking-widest mt-1">
              Input narasi untuk Hari 1-3 sekaligus
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition">
            <i className="fas fa-times text-xl" />
          </button>
        </div>

        {/* Tab Header */}
        <div className="flex bg-slate-100 p-2 gap-2 border-b">
          {[1, 2, 3].map(day => (
            <button
              key={day}
              onClick={() => setActiveTab(day)}
              className={`flex-1 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider transition-all ${
                activeTab === day 
                  ? 'bg-white text-blue-600 shadow-sm' 
                  : 'text-slate-400 hover:bg-white/50 hover:text-slate-600'
              }`}
            >
              Hari {day}
              {texts[day]?.trim() && <span className="ml-2 w-1.5 h-1.5 rounded-full bg-blue-500 inline-block" />}
            </button>
          ))}
        </div>

        <div className="p-6">
          {!isProcessing ? (
            <div className="space-y-4">
              <div className="relative">
                <textarea
                  className="w-full h-72 p-6 rounded-2xl border-2 border-slate-100 focus:border-blue-500 outline-none transition-all text-sm font-medium text-slate-700 bg-slate-50 shadow-inner resize-none"
                  placeholder={`Masukkan narasi untuk HARI ${activeTab} di sini...\nContoh: WASPADA Hujan Sedang-Lebat: Kupang, Belu...`}
                  value={texts[activeTab]}
                  onChange={(e) => setTexts(prev => ({ ...prev, [activeTab]: e.target.value }))}
                />
                <button 
                  onClick={() => handleClearTab(activeTab)}
                  className="absolute bottom-4 right-4 bg-white/80 hover:bg-white border text-slate-400 hover:text-red-500 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase transition-all shadow-sm"
                >
                  <i className="fas fa-trash-alt mr-1.5" />
                  Hapus Teks
                </button>
                <div className="absolute top-4 right-4 text-[10px] bg-slate-200/50 px-2 py-1 rounded font-bold text-slate-500 pointer-events-none">
                   TAB HARI {activeTab}
                </div>
              </div>

              <button
                onClick={handleProcess}
                disabled={!hasAnyText}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-black py-4 rounded-2xl shadow-lg transition transform active:scale-[0.98] flex items-center justify-center gap-3 uppercase tracking-wider text-sm"
              >
                <i className="fas fa-microchip" />
                Proses Semua Hari
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-500 flex items-center justify-center text-white shadow-md">
                   <i className="fas fa-search" />
                </div>
                <div>
                   <h4 className="text-xs font-black text-blue-900 uppercase">Preview Deteksi - HARI {activeTab}</h4>
                   <p className="text-[10px] text-blue-600 font-medium italic">Tinjau hasil deteksi sebelum menerapkan data.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 h-[350px] overflow-y-auto pr-2 custom-scrollbar">
                {previews[activeTab] ? CATEGORIES.map(cat => (
                  <div key={cat.id} className="bg-slate-50 p-4 rounded-2xl border border-slate-100 shadow-xs">
                    <div className="flex items-center gap-2 mb-3 border-b border-slate-200 pb-2">
                      <span className={`w-2 h-2 rounded-full bg-${cat.color}-500 shadow-xs`} />
                      <span className={`text-[10px] font-black uppercase text-${cat.color}-600`}>{cat.label}</span>
                      <span className="ml-auto text-[10px] font-bold text-slate-400">{previews[activeTab][cat.id]?.length || 0}</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {previews[activeTab][cat.id]?.length > 0 ? (
                        previews[activeTab][cat.id].map(kab => (
                          <span key={kab} className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-600 shadow-xs">
                            {kab}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] text-slate-300 italic font-medium">Tidak ada wilayah</span>
                      )}
                    </div>
                  </div>
                )) : (
                  <div className="col-span-2 flex flex-col items-center justify-center py-20 text-slate-300 italic font-medium">
                     <i className="fas fa-ghost text-4xl mb-4 opacity-20" />
                     Tidak ada teks untuk Hari {activeTab}
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setIsProcessing(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black py-4 rounded-2xl transition uppercase tracking-wider text-[15px]"
                >
                  <i className="fas fa-edit mr-2" />
                  Edit Teks
                </button>
                <button
                  onClick={handleConfirm}
                  className="flex-[2] bg-emerald-600 hover:bg-emerald-700 text-white font-black py-4 rounded-2xl shadow-lg transition transform active:scale-[0.98] uppercase tracking-wider text-[15px] flex items-center justify-center gap-2"
                >
                  <i className="fas fa-check-double" />
                  TERAPKAN KE FORM (OVERWRITE)
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="bg-slate-50 p-4 border-t border-slate-100 text-center flex justify-center gap-6">
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
            <i className="fas fa-shield-alt mr-1" /> Overwrite Mode Active
          </p>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
            <i className="fas fa-bolt mr-1" /> Smart Match V2.0
          </p>
        </div>
      </div>
    </div>
  );
}
