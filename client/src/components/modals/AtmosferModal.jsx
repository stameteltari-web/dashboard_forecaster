import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { ModalWrapper } from '../Modals';
import { createPortal } from 'react-dom';

export default function AtmosferModal({ isOpen, onClose }) {
  const [assets, setAssets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [fullscreenImage, setFullscreenImage] = useState(null);

  useEffect(() => {
    if (isOpen) {
      loadAssets();
    } else {
      setFullscreenImage(null);
    }
  }, [isOpen]);

  const loadAssets = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAssets();
      setAssets(data);
    } catch (err) {
      setError(err.message || 'Gagal memuat assets');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const assetFields = [
    { name: 'angin_3000ft', label: 'Angin 3000ft' },
    { name: 'angin_3000ft_h1', label: 'Angin 3000ft (H+1)' },
    { name: 'mjo', label: 'MJO' },
    { name: 'olr', label: 'OLR' },
    { name: 'sst_analysis', label: 'SST Analysis' },
    { name: 'tekanan_udara', label: 'Tekanan Udara' }
  ];

  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} zIndex="z-[20000]" overlayClass="bg-slate-900/60">
      <div className="bg-white w-full max-w-5xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-fade-in">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50 to-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex justify-center items-center">
              <i className="fas fa-globe-asia text-lg"></i>
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-800 tracking-tight">Dinamika Atmosfer Terkini</h2>
              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">BMKG El Tari - Nusa Tenggara Timur</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700 transition-colors flex justify-center items-center"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50 custom-scrollbar">
          {loading ? (
            <div className="flex flex-col h-64 items-center justify-center gap-4 text-blue-500">
              <i className="fas fa-circle-notch fa-spin text-4xl"></i>
              <span className="text-xs font-black tracking-widest uppercase text-slate-400">Sedang mengunduh sumber...</span>
            </div>
          ) : error ? (
            <div className="flex h-64 items-center justify-center">
              <div className="bg-red-50 text-red-500 px-6 py-4 rounded-xl border border-red-100 font-bold text-sm">
                <i className="fas fa-exclamation-triangle mr-2"></i> {error}
              </div>
            </div>
          ) : assets ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {assetFields.map((field) => {
                const url = assets[field.name];
                return (
                  <div key={field.name} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 hover:shadow-md transition-shadow group flex flex-col">
                    <h3 className="text-xs font-black text-slate-700 uppercase tracking-widest mb-3 border-b border-slate-100 pb-2 flex justify-between items-center">
                      {field.label}
                      {url && (
                        <button 
                          onClick={() => setFullscreenImage(url)}
                          className="text-blue-500 hover:text-blue-700 active:scale-95 transition-transform"
                          title="Perbesar Animasi"
                        >
                          <i className="fas fa-expand"></i>
                        </button>
                      )}
                    </h3>
                    
                    <div className="flex-1 bg-slate-100 rounded-xl overflow-hidden min-h-[200px] flex items-center justify-center relative cursor-pointer"
                         onClick={() => url && setFullscreenImage(url)}>
                      {url ? (
                        <img 
                           src={url} 
                           alt={field.label} 
                           className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300" 
                           onError={(e) => { e.target.style.display='none'; e.target.nextSibling.style.display='flex'; }}
                        />
                      ) : (
                        <div className="text-slate-400 text-xs font-bold uppercase tracking-widest">
                           <i className="fas fa-ban mr-2"></i> Kosong
                        </div>
                      )}
                      <div className="absolute inset-0 hidden items-center justify-center text-xs font-bold text-slate-400">
                        <i className="fas fa-broken-image text-lg mr-2"></i> URL Rusak
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Fullscreen Lightbox Portal */}
        {fullscreenImage && createPortal(
          <div 
            className="fixed inset-0 z-30000 bg-black/95 flex items-center justify-center p-4 animate-fade-in cursor-pointer"
            onClick={() => setFullscreenImage(null)}
          >
            <img 
               src={fullscreenImage} 
               alt="Fullscreen" 
               className="max-w-full max-h-[90vh] object-contain shadow-2xl rounded-sm"
               onClick={(e) => e.stopPropagation()}
            />
            <button 
               className="absolute top-6 right-6 w-12 h-12 bg-white/10 hover:bg-white/20 text-white rounded-full flex items-center justify-center transition-colors border border-white/20"
               onClick={(e) => { e.stopPropagation(); setFullscreenImage(null); }}
            >
               <i className="fas fa-times text-xl"></i>
            </button>
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 bg-black/50 rounded-full text-white text-xs font-mono tracking-widest border border-white/10">
               KLIK DIMANA SAJA UNTUK MENUTUP
            </div>
          </div>,
          document.body
        )}
      </div>
    </ModalWrapper>
  );
}

