import React, { useState, useRef } from 'react';
import html2canvas from 'html2canvas';
import { X, Download, Sparkles } from 'lucide-react';

export default function ArchiveInfographicModal({ isOpen, onClose, title, slides = [], loading }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const iframeRef = useRef(null);

  if (!isOpen) return null;

  const currentSlide = slides[activeIdx] || slides[0];

  const handleDownloadPng = async () => {
    if (!iframeRef.current || !currentSlide) return;
    setDownloading(true);
    try {
      const doc = iframeRef.current.contentDocument;
      if (!doc || !doc.body) return;
      const canvas = await html2canvas(doc.body, {
        width: 1080,
        height: 1350,
        scale: 1,
        useCORS: true,
        backgroundColor: null,
      });
      const link = document.createElement('a');
      link.download = `${(currentSlide.slideName || 'infografis').replace(/\s+/g, '_')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Export PNG failed:', err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-[#182168] text-white">
          <div className="flex items-center gap-2.5">
            <Sparkles size={16} className="text-[#FAC016]" />
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider">Infografis EJS — {title}</h3>
              <p className="text-[10px] text-white/70">Resolusi 1080×1350px</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentSlide && (
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadPng}
                className="px-3 py-1.5 rounded-xl bg-[#60A945] hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Download size={13} /> {downloading ? 'Mengekspor...' : 'Unduh PNG'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Slide Tabs */}
        {slides.length > 1 && (
          <div className="px-5 py-2.5 border-b border-slate-100 bg-slate-50 flex flex-wrap gap-1.5">
            {slides.map((s, idx) => (
              <button
                key={s.id || idx}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  activeIdx === idx
                    ? 'bg-[#1A499A] text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {s.slideName || `Slide ${idx + 1}`}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-auto p-5 bg-slate-100 flex items-center justify-center">
          {loading ? (
            <div className="py-20 text-xs font-bold text-slate-500">Merender Infografis EJS...</div>
          ) : !currentSlide ? (
            <div className="py-20 text-xs font-bold text-slate-400">
              Belum ada slide Infografis EJS aktif untuk produk ini.
            </div>
          ) : (
            <div
              className="bg-white rounded-2xl shadow-lg overflow-hidden border border-slate-200"
              style={{ width: 432, height: 540 }}
            >
              <iframe
                ref={iframeRef}
                title="Archive Infographic Preview"
                srcDoc={currentSlide.html}
                style={{
                  width: 1080,
                  height: 1350,
                  transform: 'scale(0.4)',
                  transformOrigin: 'top left',
                  border: 'none',
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
