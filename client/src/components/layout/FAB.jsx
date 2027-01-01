import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layers, Grid, Wrench, ChevronLeft } from 'lucide-react';
import { MAIN_PRODUCTS, OTHER_PRODUCTS, toolsFor } from './navConfig';
import { useDashboardMode } from '@/context/DashboardModeContext';

export default function FAB() {
  const navigate = useNavigate();
  const { isObserver } = useDashboardMode();
  const [hoveredGroup, setHoveredGroup] = useState(null); // 'main' | 'tools' | 'other' | null

  return (
    <div
      className="fixed bottom-6 right-6 z-[9999] group"
      onMouseLeave={() => setHoveredGroup(null)}
    >
      {/* Category Pills above main FAB */}
      <div
        className="absolute bottom-full right-0 pb-4
                   invisible opacity-0 translate-y-4 pointer-events-none
                   group-hover:visible group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto
                   transition-all duration-300"
      >
        <div className="flex flex-col-reverse items-end gap-3">
          {/* Produk Utama Category */}
          <div
            className="relative"
            onMouseEnter={() => setHoveredGroup('main')}
          >
            <button
              type="button"
              onClick={() => setHoveredGroup((prev) => (prev === 'main' ? null : 'main'))}
              className="flex items-center gap-2.5 pl-4 pr-3 py-2.5 bg-[#1A499A] text-white rounded-full shadow-lg hover:brightness-110 transition-all active:scale-95 whitespace-nowrap"
            >
              <ChevronLeft size={13} className="text-[#FAC016]" />
              <span className="text-[10px] font-black uppercase tracking-wider">Produk Utama</span>
              <div className="w-7 h-7 bg-white/20 rounded-full flex items-center justify-center">
                <Layers size={13} />
              </div>
            </button>

            {/* Left Flyout Droplist for Produk Utama */}
            {hoveredGroup === 'main' && (
              <div className="absolute right-full bottom-0 pr-3 z-50">
                <div className="w-60 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 space-y-1">
                  <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-[#1A499A] border-b border-slate-100">
                    Produk Utama
                  </div>
                  {MAIN_PRODUCTS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => {
                          setHoveredGroup(null);
                          navigate(item.path);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-bold text-[#182168] hover:bg-[#1A499A]/10 transition-colors"
                      >
                        <Icon size={14} className="text-[#1A499A] shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Tools Category */}
          <div
            className="relative"
            onMouseEnter={() => setHoveredGroup('tools')}
          >
            <button
              type="button"
              onClick={() => setHoveredGroup((prev) => (prev === 'tools' ? null : 'tools'))}
              className="flex items-center gap-2.5 pl-4 pr-3 py-2.5 bg-[#F36821] text-white rounded-full shadow-lg hover:brightness-110 transition-all active:scale-95 whitespace-nowrap"
            >
              <ChevronLeft size={13} className="text-[#FAC016]" />
              <span className="text-[10px] font-black uppercase tracking-wider">Tools</span>
              <div className="w-7 h-7 bg-white/20 rounded-full flex items-center justify-center">
                <Wrench size={13} />
              </div>
            </button>

            {/* Left Flyout Droplist for Tools */}
            {hoveredGroup === 'tools' && (
              <div className="absolute right-full bottom-0 pr-3 z-50">
                <div className="w-64 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 space-y-1 max-h-80 overflow-y-auto custom-scrollbar">
                  <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-[#F36821] border-b border-slate-100">
                    Tools
                  </div>
                  {toolsFor(isObserver).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => {
                          setHoveredGroup(null);
                          navigate(item.path);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-bold text-[#182168] hover:bg-[#F36821]/10 transition-colors"
                      >
                        <Icon size={14} className="text-[#F36821] shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Produk Lainnya Category */}
          <div
            className="relative"
            onMouseEnter={() => setHoveredGroup('other')}
          >
            <button
              type="button"
              onClick={() => setHoveredGroup((prev) => (prev === 'other' ? null : 'other'))}
              className="flex items-center gap-2.5 pl-4 pr-3 py-2.5 bg-[#60A945] text-white rounded-full shadow-lg hover:brightness-110 transition-all active:scale-95 whitespace-nowrap"
            >
              <ChevronLeft size={13} className="text-[#FAC016]" />
              <span className="text-[10px] font-black uppercase tracking-wider">Produk Lainnya</span>
              <div className="w-7 h-7 bg-white/20 rounded-full flex items-center justify-center">
                <Grid size={13} />
              </div>
            </button>

            {/* Left Flyout Droplist for Produk Lainnya */}
            {hoveredGroup === 'other' && (
              <div className="absolute right-full bottom-0 pr-3 z-50">
                <div className="w-64 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 space-y-1 max-h-80 overflow-y-auto custom-scrollbar">
                  <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-[#60A945] border-b border-slate-100">
                    Produk Lainnya
                  </div>
                  {OTHER_PRODUCTS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => {
                          setHoveredGroup(null);
                          navigate(item.path);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-bold text-[#182168] hover:bg-[#60A945]/10 transition-colors"
                      >
                        <Icon size={14} className="text-[#60A945] shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Trigger Button */}
      <button
        type="button"
        onClick={() => navigate('/')}
        className="w-14 h-14 bg-[#182168] text-white rounded-full shadow-xl flex items-center justify-center text-xl transition-all duration-300 group-hover:rotate-45 active:scale-90 border-2 border-[#FAC016] relative overflow-hidden"
        title="Aksi Cepat"
      >
        <i className="fas fa-plus transition-all duration-300 group-hover:opacity-0 group-hover:scale-0"></i>
        <i className="fas fa-home absolute transition-all duration-300 opacity-0 scale-0 group-hover:opacity-100 group-hover:scale-100 -rotate-45"></i>
      </button>
    </div>
  );
}
