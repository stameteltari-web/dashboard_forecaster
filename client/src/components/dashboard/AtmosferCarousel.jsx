import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Wind, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import api from '../../api/client';

/**
 * Token Replacement Engine (UTC)
 */
const processPattern = (pattern) => {
  if (!pattern) return '';
  const d = new Date();
  const getInfo = (offset = 0) => {
    const target = new Date();
    target.setUTCDate(target.getUTCDate() + offset);
    const yyyy = String(target.getUTCFullYear());
    const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(target.getUTCDate()).padStart(2, '0');
    return { yyyy, mm, dd, full: `${yyyy}${mm}${dd}` };
  };

  const today = getInfo(0);
  const tomorrow = getInfo(1);
  const yesterday = getInfo(-1);

  return pattern
    .replace(/{{today}}/g, today.full)
    .replace(/{{tomorrow}}/g, tomorrow.full)
    .replace(/{{yesterday}}/g, yesterday.full)
    .replace(/{{year}}/g, today.yyyy)
    .replace(/{{month}}/g, today.mm)
    .replace(/{{day}}/g, today.dd)
    .replace(/{{prevYear}}/g, yesterday.yyyy)
    .replace(/{{prevMonth}}/g, yesterday.mm);
};

const DEFAULT_ASSETS = [
  { label: 'Angin 3000ft', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/Angin3000ft/Streamline_{{today}}070000.jpg' },
  { label: 'Angin 3000ft (H+1)', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/Angin3000ft/Streamline_{{tomorrow}}070000.jpg' },
  { label: 'MJO Phase Diagram', urlPattern: 'https://www.bom.gov.au/clim_data/IDCKGEM000/rmm.phase.Last40days.gif' },
  { label: 'OLR Anomalies', urlPattern: 'https://ncics.org/pub/mjo/v2/map/olr.cfs.all.indonesia.1.png' },
  { label: 'SST Analysis', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/mfy/ecmwf/Analisis/sst_anal_sea_dy.png' },
  { label: 'Tekanan Udara (Isobar)', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/mfy/archive/isobar12utc/{{prevYear}}/{{prevMonth}}/{{yesterday}}-isobar12utc.png' }
];

export default function AtmosferCarousel({ onIndexChange, isLocked, onConfigLoaded }) {
  const [config, setConfig] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  const lastWheelTime = useRef(0);

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const data = await api.getAssets();
        const items = (data.items || []).length > 0 ? data.items : DEFAULT_ASSETS;
        setConfig(items);
        if (onConfigLoaded) onConfigLoaded(items);
      } catch (err) {
        console.error('Failed to load asset config:', err);
        setConfig(DEFAULT_ASSETS);
        if (onConfigLoaded) onConfigLoaded(DEFAULT_ASSETS);
      } finally {
        setLoading(false);
      }
    };
    loadConfig();
  }, []);

  useEffect(() => {
    if (isFullscreenOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isFullscreenOpen]);

  useEffect(() => {
    if (onIndexChange) onIndexChange(currentIndex);
  }, [currentIndex, onIndexChange]);

  const effectivelyPaused = isPaused || isLocked;

  const slides = useMemo(() => {
    return config.map(item => ({
      label: item.label,
      url: processPattern(item.urlPattern)
    }));
  }, [config]);

  useEffect(() => {
    if (loading || slides.length === 0 || effectivelyPaused || isFullscreenOpen) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [loading, slides.length, effectivelyPaused, isFullscreenOpen]);

  const handleNext = () => setCurrentIndex((prev) => (prev + 1) % slides.length);
  const handlePrev = () => setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);

  const handleWheel = (e) => {
    if (isFullscreenOpen) {
       e.stopPropagation();
       const now = Date.now();
       if (now - lastWheelTime.current < 500) return;
       if (e.deltaY > 0) { handleNext(); lastWheelTime.current = now; }
       else if (e.deltaY < 0) { handlePrev(); lastWheelTime.current = now; }
    }
  };

  const getProxiedUrl = (url, force = false) => {
    if (!url) return '';
    return `/api/assets/proxy?url=${encodeURIComponent(url)}${force ? '&force=true' : ''}&k=${refreshKey}`;
  };

  if (loading) {
    return (
      <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm p-6 h-full flex flex-col items-center justify-center gap-4 text-blue-500 min-h-[300px]">
        <i className="fas fa-circle-notch fa-spin text-4xl"></i>
        <span className="text-[10px] font-black tracking-widest uppercase text-slate-400">Menghubungkan Satelit...</span>
      </div>
    );
  }

  if (slides.length === 0) return null;

  const currentSlide = slides[currentIndex];

  return (
    <div 
      className="bg-white rounded-[2.5rem] border border-slate-200 overflow-hidden shadow-sm relative group h-[500px] flex flex-col"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shadow-sm">
            <Wind size={20} />
          </div>
          <div>
            <h3 className="text-[11px] font-black text-slate-800 uppercase tracking-widest leading-none mb-1.5 flex items-center gap-2">
              Dinamika Atmosfer & Radar
              <span className="text-[8px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-600 uppercase">Live</span>
            </h3>
            <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tighter italic leading-none truncate max-w-[150px] sm:max-w-xs">{currentSlide.label}</p>
          </div>
        </div>
        <div className="flex gap-2">
           <button onClick={handlePrev} className="w-10 h-10 rounded-xl border bg-white flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition shadow-sm active:scale-95"><ChevronLeft size={20} /></button>
           <button onClick={handleNext} className="w-10 h-10 rounded-xl border bg-white flex items-center justify-center text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition shadow-sm active:scale-95"><ChevronRight size={20} /></button>
        </div>
      </div>
      
      <div 
         className="flex-1 min-h-[300px] h-full bg-slate-900 relative overflow-hidden rounded-b-[2.5rem] flex items-center justify-center cursor-zoom-in isolate"
         style={{ transform: 'translateZ(0)' }}
         onClick={() => currentSlide.url && setIsFullscreenOpen(true)}
      >
         <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-indigo-900/40 via-transparent to-black/60 z-10 pointer-events-none rounded-b-[2.5rem]"></div>
         {/* Subtle pattern background for dark immersive feel */}
         <div className="w-full h-full absolute inset-0 opacity-20 hover:opacity-10 transition-opacity bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] pointer-events-none"></div>
         
         <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-white/10 font-mono text-[10px] sm:text-[14px] font-black tracking-[0.5em] sm:tracking-[1em] uppercase z-0 pointer-events-none text-center whitespace-nowrap">
            VISUALISASI ATMOSFER
         </span>

         <div className="absolute inset-0 p-4 pb-12">
           {currentSlide.url ? (
             <img 
                key={`${currentSlide.url}-${refreshKey}`}
                src={getProxiedUrl(currentSlide.url, isRefreshing)} 
                alt={currentSlide.label} 
                className="w-full h-full object-contain filter drop-shadow-[0_0_15px_rgba(255,255,255,0.1)] group-hover:scale-105 transition-transform duration-700 animate-fade-in"
                onError={(e) => {
                  e.target.style.display = 'none';
                }}
             />
           ) : (
             <div className="w-full h-full flex items-center justify-center z-20 text-slate-500 italic text-[10px] uppercase tracking-widest font-bold">No Image Source</div>
           )}
         </div>
         
         <div className="absolute bottom-6 left-6 right-6 flex justify-between items-end z-30 translate-y-4 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300">
            <div className="bg-white/95 backdrop-blur-md p-4 rounded-2xl shadow-2xl border border-white/20 max-w-sm hidden md:block">
              <p className="text-[10px] font-black text-slate-800 uppercase leading-none mb-2 tracking-widest">Interpretasi AI (Preview)</p>
              <p className="text-[10px] text-slate-600 font-bold leading-relaxed italic">
                 Klik gambar untuk membuka layar penuh dan melakukan pencetakan visualisasi terbaru.
              </p>
            </div>
            <button className="bg-white/95 p-3 rounded-2xl shadow-xl text-slate-700 hover:text-blue-600 hover:scale-110 transition-all border border-white/20 ml-auto md:ml-0">
              <ExternalLink size={20} />
            </button>
         </div>

         {/* Navigation Dots */}
         <div className="absolute top-4 right-4 z-30 flex gap-1.5">
           {slides.map((_, idx) => (
              <div 
                 key={idx}
                 className={`h-1.5 rounded-full transition-all duration-300 ${idx === currentIndex ? 'bg-indigo-400 w-4 shadow-[0_0_5px_rgba(129,140,248,0.8)]' : 'bg-white/30 w-1.5'}`}
              />
           ))}
         </div>
      </div>

      {isFullscreenOpen && createPortal(
        <div 
          className="fixed inset-0 z-[100000] bg-black/80 backdrop-blur-md flex flex-col items-center justify-center animate-fade-in p-4"
          onClick={() => setIsFullscreenOpen(false)}
          onWheel={handleWheel}
        >
          <div className="fixed top-0 inset-x-0 p-6 flex items-center justify-between z-50 bg-gradient-to-b from-black/60 to-transparent pointer-events-none">
             <div className="flex flex-col pointer-events-auto">
                <h4 className="text-white text-lg font-black tracking-tight uppercase leading-none mb-1">
                   {currentSlide.label}
                </h4>
                <div className="flex items-center gap-2">
                   <span className="px-2 py-0.5 rounded bg-indigo-600 text-[10px] font-black text-white uppercase tracking-widest">Active Map</span>
                   <span className="text-white/60 text-[10px] font-bold uppercase tracking-widest">Slide {currentIndex + 1} of {slides.length}</span>
                </div>
             </div>
             <button 
                className="w-12 h-12 bg-white/10 hover:bg-white/20 text-white rounded-full flex items-center justify-center transition-colors border border-white/20 active:scale-90 pointer-events-auto"
                onClick={() => setIsFullscreenOpen(false)}
             >
                <i className="fas fa-times text-xl"></i>
             </button>
          </div>

          <button className="fixed left-6 top-1/2 -translate-y-1/2 w-16 h-16 bg-white/10 hover:bg-white/20 text-white rounded-full flex items-center justify-center transition-all border border-white/20 active:scale-90 z-50 pointer-events-auto" onClick={(e) => { e.stopPropagation(); handlePrev(); }}>
            <ChevronLeft size={32} />
          </button>

          <div className="relative max-w-[90vw] max-h-[80vh] group/light" onClick={(e) => e.stopPropagation()}>
             <img 
                src={getProxiedUrl(currentSlide.url)} 
                alt="Fullscreen" 
                className="max-w-full max-h-[80vh] object-contain shadow-[0_0_40px_rgba(0,0,0,0.5)] rounded-lg animate-fade-in"
             />
          </div>

          <button className="fixed right-6 top-1/2 -translate-y-1/2 w-16 h-16 bg-white/10 hover:bg-white/20 text-white rounded-full flex items-center justify-center transition-all border border-white/20 active:scale-90 z-50 pointer-events-auto" onClick={(e) => { e.stopPropagation(); handleNext(); }}>
            <ChevronRight size={32} />
          </button>
        </div>,
        document.body
      )}
    </div>
  );
}
