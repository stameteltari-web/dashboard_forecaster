import React, { Suspense, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, X } from 'lucide-react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal alat bantu: hampir selebar layar, penuh di HP. Isinya komponen halaman yang sama;
 * draf tersimpan lewat useFormSession, jadi menutup modal atau pindah ke halaman tidak menghilangkan isian.
 */
export default function ToolModal({ tool, onClose, onOpenPage, children }) {
  const boxRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    boxRef.current?.focus();
    const onKey = (e) => {
      const box = boxRef.current;
      // Peta layar penuh dirender di luar modal (portal): Esc dan Tab menjadi urusannya.
      if (!box || document.querySelector('[data-map-full]')) return;
      if (e.key === 'Escape') {
        closeRef.current();
      } else if (e.key === 'Tab') {
        const items = [...box.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        const at = document.activeElement;
        if (e.shiftKey && (at === first || at === box)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
      }
    };
    // capture: diperiksa sebelum peta memproses Esc-nya sendiri.
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, []);

  const Icon = tool.icon;
  // z 9999: di atas tombol cepat (urutan DOM), di bawah toast (10000) dan modal login.
  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-slate-950/70 flex items-center justify-center sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tool-modal-title"
        tabIndex={-1}
        className="w-full h-full sm:h-[94vh] max-w-[1600px] bg-[#F3F5F8] sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden outline-none font-sans text-slate-800"
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 bg-[#182168] text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <Icon size={18} className="text-[#FAC016] shrink-0" />
            <div className="min-w-0">
              <h2 id="tool-modal-title" className="font-display text-base font-semibold leading-tight truncate">{tool.label}</h2>
              <p className="hidden sm:block text-xs text-white/80 truncate">{tool.subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenPage}
              aria-label="Buka halaman"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold whitespace-nowrap"
            >
              <ExternalLink size={14} /> <span className="hidden sm:inline">Buka halaman</span>
            </button>
            <button type="button" onClick={onClose} aria-label="Tutup" className="w-8 h-8 inline-flex items-center justify-center rounded-lg hover:bg-white/20">
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
          <Suspense fallback={<p className="py-24 text-center text-sm text-slate-600"><i className="fas fa-spinner fa-spin mr-2" />Memuat alat…</p>}>
            {children}
          </Suspense>
        </div>
      </div>
    </div>,
    document.body,
  );
}
