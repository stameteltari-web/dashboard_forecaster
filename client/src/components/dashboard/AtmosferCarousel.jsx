import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Wind, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import api from '../../api/client';
import SupergraphicPattern from '../shared/SupergraphicPattern';

/**
 * Token Replacement Engine (UTC)
 */
const processPattern = (pattern) => {
  if (!pattern) return '';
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
  { label: 'Tekanan Udara (Isobar)', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/mfy/archive/isobar12utc/{{prevYear}}/{{prevMonth}}/{{yesterday}}-isobar12utc.png' },
];

export default function AtmosferCarousel({ onIndexChange, isLocked, onConfigLoaded }) {
  const [config, setConfig] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [trackIndex, setTrackIndex] = useState(0);
  const [isTransitionEnabled, setIsTransitionEnabled] = useState(true);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);
  const [cardsPerView, setCardsPerView] = useState(3);
  const [failedUrls, setFailedUrls] = useState({});

  const containerRef = useRef(null);
  const lastWheelTime = useRef(0);
  const onConfigLoadedRef = useRef(onConfigLoaded);
  const currentIndexRef = useRef(0);
  const snapTimeoutRef = useRef(null);
  const rafRef = useRef(null);

  useEffect(() => {
    onConfigLoadedRef.current = onConfigLoaded;
  }, [onConfigLoaded]);

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const data = await api.getAssets();
        const rawItems = (data.items || []).length > 0 ? data.items : DEFAULT_ASSETS;
        const items = rawItems.filter((item) => item.showOnDashboard !== false);
        setConfig(items);
        if (onConfigLoadedRef.current) onConfigLoadedRef.current(items);
      } catch (err) {
        console.error('Failed to load asset config:', err);
        setConfig(DEFAULT_ASSETS);
        if (onConfigLoadedRef.current) onConfigLoadedRef.current(DEFAULT_ASSETS);
      } finally {
        setLoading(false);
      }
    };
    loadConfig();
  }, []);

  // Measure actual card width so number of visible products adapts smoothly (even when sidebar toggles)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateCount = (width) => {
      if (width >= 1080) setCardsPerView(4);
      else if (width >= 720) setCardsPerView(3);
      else if (width >= 460) setCardsPerView(2);
      else setCardsPerView(1);
    };

    updateCount(el.clientWidth);

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          updateCount(entry.contentRect.width);
        }
      });
      observer.observe(el);
      return () => observer.disconnect();
    }
    return undefined;
  }, [loading]);

  useEffect(() => {
    if (isFullscreenOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isFullscreenOpen]);

  useEffect(() => {
    if (onIndexChange) onIndexChange(currentIndex);
  }, [currentIndex, onIndexChange]);

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    return () => {
      if (snapTimeoutRef.current) clearTimeout(snapTimeoutRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const effectivelyPaused = isPaused || isLocked;

  const slides = useMemo(() => {
    return config.map((item) => ({
      label: item.label,
      url: processPattern(item.urlPattern),
    }));
  }, [config]);

  const totalSlides = slides.length;
  const visibleCount = totalSlides > 0 ? Math.min(cardsPerView, totalSlides) : 1;
  const canSlide = totalSlides > visibleCount;
  const cloneOffset = canSlide ? visibleCount : 0;

  const trackSlides = useMemo(() => {
    if (totalSlides === 0) return [];
    if (!canSlide) {
      return slides.map((slide, idx) => ({
        ...slide,
        actualIndex: idx,
        trackKey: `single-${idx}-${slide.label}`,
      }));
    }

    const prefix = slides.slice(totalSlides - cloneOffset).map((slide, idx) => ({
      ...slide,
      actualIndex: totalSlides - cloneOffset + idx,
      trackKey: `prefix-${idx}-${slide.label}`,
    }));
    const main = slides.map((slide, idx) => ({
      ...slide,
      actualIndex: idx,
      trackKey: `main-${idx}-${slide.label}`,
    }));
    const suffix = slides.slice(0, cloneOffset).map((slide, idx) => ({
      ...slide,
      actualIndex: idx,
      trackKey: `suffix-${idx}-${slide.label}`,
    }));

    return [...prefix, ...main, ...suffix];
  }, [slides, totalSlides, canSlide, cloneOffset]);

  const reEnableTransitionNextFrame = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = requestAnimationFrame(() => {
        setIsTransitionEnabled(true);
      });
    });
  }, []);

  // Re-align track position cleanly when layout width or product count changes
  useEffect(() => {
    if (totalSlides === 0) return;
    const safeCurrent = currentIndexRef.current % totalSlides;
    if (safeCurrent !== currentIndexRef.current) {
      setCurrentIndex(safeCurrent);
    }
    setIsTransitionEnabled(false);
    setTrackIndex(canSlide ? cloneOffset + safeCurrent : 0);
    reEnableTransitionNextFrame();
  }, [canSlide, cloneOffset, totalSlides, reEnableTransitionNextFrame]);

  const normalizeTrackAtBoundary = useCallback(
    (pos) => {
      if (!canSlide || totalSlides === 0) return false;
      if (pos >= cloneOffset + totalSlides) {
        setIsTransitionEnabled(false);
        setTrackIndex(pos - totalSlides);
        reEnableTransitionNextFrame();
        return true;
      }
      if (pos < cloneOffset) {
        setIsTransitionEnabled(false);
        setTrackIndex(pos + totalSlides);
        reEnableTransitionNextFrame();
        return true;
      }
      return false;
    },
    [canSlide, cloneOffset, totalSlides, reEnableTransitionNextFrame]
  );

  // Safety fallback in case transitionend doesn't fire (e.g., background tab)
  useEffect(() => {
    if (snapTimeoutRef.current) clearTimeout(snapTimeoutRef.current);
    if (!canSlide || totalSlides === 0) return;
    if (trackIndex >= cloneOffset + totalSlides || trackIndex < cloneOffset) {
      snapTimeoutRef.current = setTimeout(() => {
        normalizeTrackAtBoundary(trackIndex);
      }, 760);
    }
    return () => {
      if (snapTimeoutRef.current) clearTimeout(snapTimeoutRef.current);
    };
  }, [trackIndex, canSlide, cloneOffset, totalSlides, normalizeTrackAtBoundary]);

  const handleNext = useCallback(() => {
    if (!canSlide || totalSlides === 0 || trackIndex >= cloneOffset + totalSlides) return;
    setIsTransitionEnabled(true);
    setTrackIndex(trackIndex + 1);
    setCurrentIndex((c) => (c + 1) % totalSlides);
  }, [canSlide, totalSlides, cloneOffset, trackIndex]);

  const handlePrev = useCallback(() => {
    if (!canSlide || totalSlides === 0 || trackIndex < cloneOffset) return;
    setIsTransitionEnabled(true);
    setTrackIndex(trackIndex - 1);
    setCurrentIndex((c) => (c - 1 + totalSlides) % totalSlides);
  }, [canSlide, totalSlides, cloneOffset, trackIndex]);

  const handleSelectSlide = useCallback(
    (idx) => {
      if (!canSlide || totalSlides === 0) return;
      setIsTransitionEnabled(true);
      setCurrentIndex(idx);
      setTrackIndex(cloneOffset + idx);
    },
    [canSlide, totalSlides, cloneOffset]
  );

  const handleTrackTransitionEnd = (e) => {
    if (e.target !== e.currentTarget || e.propertyName !== 'transform') return;
    if (snapTimeoutRef.current) {
      clearTimeout(snapTimeoutRef.current);
      snapTimeoutRef.current = null;
    }
    normalizeTrackAtBoundary(trackIndex);
  };

  useEffect(() => {
    if (loading || !canSlide || effectivelyPaused || isFullscreenOpen) return;
    const timer = setTimeout(() => {
      handleNext();
    }, 6000);
    return () => clearTimeout(timer);
  }, [loading, canSlide, effectivelyPaused, isFullscreenOpen, trackIndex, handleNext]);

  const handleLightboxNext = () => setLightboxIndex((prev) => (prev + 1) % slides.length);
  const handleLightboxPrev = () => setLightboxIndex((prev) => (prev - 1 + slides.length) % slides.length);

  const handleWheel = (e) => {
    if (isFullscreenOpen) {
      e.stopPropagation();
      const now = Date.now();
      if (now - lastWheelTime.current < 450) return;
      if (e.deltaY > 0) {
        handleLightboxNext();
        lastWheelTime.current = now;
      } else if (e.deltaY < 0) {
        handleLightboxPrev();
        lastWheelTime.current = now;
      }
    }
  };

  const getProxiedUrl = (url) => {
    if (!url) return '';
    return `/api/assets/proxy?url=${encodeURIComponent(url)}`;
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-6 flex flex-col items-center justify-center gap-3 text-[#1A499A] h-[290px]">
        <i className="fas fa-circle-notch fa-spin text-3xl"></i>
        <span className="text-[10px] font-black tracking-widest uppercase text-slate-400">
          Menghubungkan Satelit...
        </span>
      </div>
    );
  }

  if (slides.length === 0) return null;

  const activeLightboxSlide = slides[lightboxIndex] || slides[0];
  const slideWidthPct = 100 / visibleCount;

  return (
    <div
      ref={containerRef}
      className="bg-white rounded-2xl border border-[#E6E7E8] overflow-hidden shadow-sm relative flex flex-col"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Header */}
      <div className="relative px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-[#182168]/[0.03] overflow-hidden">
        <SupergraphicPattern position="top-right" size="xs" variant="light" opacity={0.05} />
        <div className="relative z-10 flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#182168] text-[#FAC016] flex items-center justify-center shadow-xs shrink-0">
            <Wind size={16} />
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-black text-[#182168] uppercase tracking-widest leading-none mb-1 flex items-center gap-2">
              <span className="truncate">Dinamika Atmosfer & Radar</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#8DC341]/20 text-[#60A945] uppercase font-black shrink-0">
                Live
              </span>
            </h3>
            <p className="text-[10px] text-slate-500 font-bold tracking-tight leading-none truncate">
              Menampilkan {visibleCount} dari {slides.length} produk • Klik peta untuk layar penuh
            </p>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 shrink-0">
          {/* Dots */}
          {canSlide && (
            <div className="hidden sm:flex items-center gap-1 mr-1">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectSlide(idx)}
                  aria-label={`Slide ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === currentIndex
                      ? 'bg-[#1A499A] w-4'
                      : 'bg-slate-300 hover:bg-[#4D99D3] w-1.5'
                  }`}
                />
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handlePrev}
            disabled={!canSlide}
            className="w-7 h-7 rounded-lg border border-[#E6E7E8] bg-white flex items-center justify-center text-slate-500 hover:text-[#1A499A] hover:border-[#4D99D3] transition shadow-xs active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
            title="Sebelumnya"
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            onClick={handleNext}
            disabled={!canSlide}
            className="w-7 h-7 rounded-lg border border-[#E6E7E8] bg-white flex items-center justify-center text-slate-500 hover:text-[#1A499A] hover:border-[#4D99D3] transition shadow-xs active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
            title="Berikutnya"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* Smooth Continuous Multi-Product Stage (Light Mode) */}
      <div className="bg-[#F3F5F8]/80 py-2.5 px-[5px]">
        <div className="overflow-hidden">
          <div
            onTransitionEnd={handleTrackTransitionEnd}
            className={`flex will-change-transform ${
              isTransitionEnabled
                ? 'transition-transform duration-700 ease-[cubic-bezier(0.25,1,0.5,1)]'
                : 'transition-none'
            }`}
            style={{
              transform: `translate3d(-${trackIndex * slideWidthPct}%, 0, 0)`,
            }}
          >
            {trackSlides.map((slide) => (
              <div
                key={slide.trackKey}
                className="shrink-0 px-[5px]"
                style={{ flexBasis: `${slideWidthPct}%`, maxWidth: `${slideWidthPct}%` }}
              >
                <div
                  onClick={() => {
                    if (!slide.url) return;
                    setLightboxIndex(slide.actualIndex);
                    setIsFullscreenOpen(true);
                  }}
                  className="group/item relative bg-white rounded-xl border border-[#E6E7E8] hover:border-[#4D99D3] hover:shadow-md overflow-hidden cursor-zoom-in transition-all flex flex-col h-[225px]"
                >
                  {/* Top label strip */}
                  <div className="px-2.5 py-1.5 bg-[#182168]/[0.03] border-b border-slate-100 flex items-center justify-between gap-1.5 shrink-0">
                    <span
                      className="text-[10px] font-black text-[#182168] uppercase tracking-tight truncate"
                      title={slide.label}
                    >
                      {slide.label}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-mono font-bold text-[#1A499A]">
                        {slide.actualIndex + 1}/{slides.length}
                      </span>
                      <Maximize2
                        size={11}
                        className="text-slate-400 group-hover/item:text-[#1A499A] transition-colors"
                      />
                    </div>
                  </div>

                  {/* Chart Image */}
                  <div className="relative flex-1 p-2 bg-white flex items-center justify-center overflow-hidden">
                    {slide.url && !failedUrls[slide.url] ? (
                      <img
                        src={getProxiedUrl(slide.url)}
                        alt={slide.label}
                        className="w-full h-full object-contain group-hover/item:scale-[1.03] transition-transform duration-500"
                        onError={() =>
                          setFailedUrls((prev) => ({ ...prev, [slide.url]: true }))
                        }
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center gap-1 px-3 text-slate-500">
                        <i className="fas fa-triangle-exclamation text-sm text-[#F36821]"></i>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                          {slide.url ? 'Gagal Memuat Gambar' : 'No Image Source'}
                        </span>
                        {slide.url && (
                          <span className="text-[10px] text-slate-400 leading-tight">
                            Pastikan host terdaftar di allowlist proxy server
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox */}
      {isFullscreenOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100000] bg-black/85 backdrop-blur-md flex flex-col items-center justify-center animate-fade-in p-4"
            onClick={() => setIsFullscreenOpen(false)}
            onWheel={handleWheel}
          >
            <div className="fixed top-0 inset-x-0 p-6 flex items-center justify-between z-50 bg-gradient-to-b from-black/70 to-transparent pointer-events-none">
              <div className="flex flex-col pointer-events-auto">
                <h4 className="text-white text-lg font-black tracking-tight uppercase leading-none mb-1">
                  {activeLightboxSlide.label}
                </h4>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#1A499A] text-[10px] font-black text-white uppercase tracking-widest">
                    Active Map
                  </span>
                  <span className="text-white/60 text-[10px] font-bold uppercase tracking-widest">
                    Produk {lightboxIndex + 1} dari {slides.length}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="w-12 h-12 bg-white/10 hover:bg-white/20 text-white rounded-full flex items-center justify-center transition-colors border border-white/20 active:scale-90 pointer-events-auto"
                onClick={() => setIsFullscreenOpen(false)}
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>

            <button
              type="button"
              className="fixed left-6 top-1/2 -translate-y-1/2 w-14 h-14 bg-white/10 hover:bg-white/20 text-white rounded-full flex items-center justify-center transition-all border border-white/20 active:scale-90 z-50 pointer-events-auto"
              onClick={(e) => {
                e.stopPropagation();
                handleLightboxPrev();
              }}
            >
              <ChevronLeft size={30} />
            </button>

            <div
              className="relative max-w-[90vw] max-h-[80vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={getProxiedUrl(activeLightboxSlide.url)}
                alt={activeLightboxSlide.label}
                className="max-w-full max-h-[80vh] object-contain shadow-[0_0_40px_rgba(0,0,0,0.5)] rounded-lg animate-fade-in"
              />
            </div>

            <button
              type="button"
              className="fixed right-6 top-1/2 -translate-y-1/2 w-14 h-14 bg-white/10 hover:bg-white/20 text-white rounded-full flex items-center justify-center transition-all border border-white/20 active:scale-90 z-50 pointer-events-auto"
              onClick={(e) => {
                e.stopPropagation();
                handleLightboxNext();
              }}
            >
              <ChevronRight size={30} />
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}
