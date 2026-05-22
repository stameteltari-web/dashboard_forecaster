import React, { useState, useEffect } from 'react';
import api from '../../api/client';

export default function GeminiInterpretation({ activeIndex, config, onAnalyzingChange, onRefreshDone }) {
  const [localConfig, setLocalConfig] = useState(config || []);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState(null);

  // Sync with global config when it updates (e.g., after analysis)
  useEffect(() => {
    if (config) setLocalConfig(config);
  }, [config]);

  const handleAnalyze = async () => {
    setIsAnalyzing(true);
    if (onAnalyzingChange) onAnalyzingChange(true);
    setError(null);
    try {
      const result = await api.analyzeAI(activeIndex);
      
      // Update local state immediately for snappy UI
      const updated = [...localConfig];
      updated[activeIndex] = {
        ...updated[activeIndex],
        ai_narrative: result.narrative,
        ai_updated_at: result.updated_at
      };
      setLocalConfig(updated);
      
      // Notify parent to refresh global data
      if (onRefreshDone) onRefreshDone();
      
    } catch (err) {
      setError(err.message || 'Gagal melakukan analisis AI.');
    } finally {
      setIsAnalyzing(false);
      if (onAnalyzingChange) onAnalyzingChange(false);
    }
  };

  const getTimeAgo = (dateStr) => {
    if (!dateStr) return null;
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now - date;
    const diffHrs = Math.floor(diffMs / (1000 * 60 * 60));
    
    if (diffHrs === 0) {
      const diffMins = Math.floor(diffMs / (1000 * 60));
      return `${diffMins || 1} menit yang lalu`;
    }
    return `${diffHrs} jam yang lalu`;
  };

  const isStale = (dateStr) => {
    if (!dateStr) return true;
    const date = new Date(dateStr);
    const now = new Date();
    const diffHrs = (now - date) / (1000 * 60 * 60);
    const isDifferentDay = date.getUTCDate() !== now.getUTCDate();
    return diffHrs > 12 || isDifferentDay;
  };

  const activeItem = localConfig[activeIndex] || {};
  const timeAgo = getTimeAgo(activeItem.ai_updated_at);
  const stale = isStale(activeItem.ai_updated_at);

  return (
    <div className="h-full bg-white rounded-2xl border border-slate-100 shadow-sm flex flex-col overflow-hidden relative group">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-50 flex items-center justify-between bg-gradient-to-r from-slate-50 to-white">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500 text-white flex justify-center items-center shadow-lg shadow-indigo-100">
            <i className="fas fa-brain text-sm"></i>
          </div>
          <div>
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest">Interpretasi Data</h3>
            <div className="flex items-center gap-2">
               <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tight">Gemini 2.5 Flash • {activeItem.label || 'Satelit'}</span>
               <div className="w-1 h-1 rounded-full bg-emerald-400 animate-pulse"></div>
            </div>
          </div>
        </div>
        <button 
          onClick={handleAnalyze}
          disabled={isAnalyzing || !activeItem.label}
          className={`flex items-center gap-2 px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 ${
            isAnalyzing 
              ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
              : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-md shadow-indigo-100'
          }`}
        >
          {isAnalyzing ? (
            <><i className="fas fa-circle-notch fa-spin"></i> Menganalisis...</>
          ) : (
            <><i className="fas fa-wand-magic-sparkles"></i> Analisis {activeItem.label || 'Slide'}</>
          )}
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 p-6 overflow-y-auto custom-scrollbar relative">
        {isAnalyzing ? (
          <div className="h-full flex flex-col items-center justify-center gap-6 animate-pulse">
             <div className="flex gap-2">
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                <div className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce"></div>
             </div>
             <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] text-center max-w-xs leading-relaxed">
                Gemini sedang mendalami data {activeItem.label}...<br/>
                <span className="text-[8px] opacity-60">Carousel dikunci agar sinkron dengan gambar.</span>
             </p>
          </div>
        ) : activeItem.ai_narrative ? (
          <div className="space-y-4 animate-fade-in">
            <div className="text-[13px] leading-relaxed text-slate-700 whitespace-pre-line font-medium italic border-l-4 border-indigo-100 pl-4 py-1">
               {activeItem.ai_narrative}
            </div>
            
            {stale && (
              <div className="bg-amber-50 border border-amber-100 p-3 rounded-xl flex items-start gap-3">
                 <i className="fas fa-clock-rotate-left text-amber-500 mt-0.5"></i>
                 <p className="text-[10px] text-amber-700 font-bold leading-tight">
                    DATA MUNGKIN SUDAH BERUBAH<br/>
                    <span className="text-[9px] font-medium opacity-70 italic lowercase">Terakhir diupdate {timeAgo}. Disarankan analisis ulang.</span>
                 </p>
              </div>
            )}
            
            {!stale && timeAgo && (
              <div className="text-[9px] font-bold text-slate-400 text-right uppercase tracking-widest pt-2 opacity-50">
                 Analisis ini diperbarui {timeAgo}
              </div>
            )}
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center gap-4 text-slate-400 px-8">
             <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center mb-2">
                <i className="fas fa-satellite text-2xl opacity-20"></i>
             </div>
             <p className="text-[11px] font-medium leading-relaxed italic">
                Belum ada interpretasi khusus untuk <strong>{activeItem.label}</strong>.<br/>
                Klik tombol di atas untuk mendapatkan penjelasan ilmiah dari AI.
             </p>
          </div>
        )}

        {error && !isAnalyzing && (
          <div className="absolute top-4 inset-x-4 bg-red-50 border border-red-100 p-3 rounded-xl flex items-center gap-3 text-red-500 animate-bounce">
             <i className="fas fa-exclamation-circle"></i>
             <span className="text-[10px] font-bold uppercase tracking-tight">{error}</span>
          </div>
        )}
      </div>

      {/* Footer Decoration */}
      <div className="bg-slate-50 px-6 py-2 border-t border-slate-50 text-[8px] font-mono text-slate-400 tracking-widest uppercase flex justify-between">
         <span>Model: Gemini-2.5-Flash (Context: {activeItem.label})</span>
         <span>Region: NTT Analysis Center</span>
      </div>
    </div>
  );
}
