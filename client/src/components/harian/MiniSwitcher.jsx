import React from 'react';
import { createPortal } from 'react-dom';

export default function MiniSwitcher({ isOpen, position, message, onSwitch, onCancel, progress }) {
  if (!isOpen) return null;

  // position = titik kursor. Kotak (lebar 288px) diletakkan di atas kursor;
  // bila terlalu dekat tepi atas layar, pindah ke bawah. Tetap di dalam viewport.
  const BOX_W = 288;
  const MARGIN = 8;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const left = Math.min(Math.max(position.x - 28, MARGIN), vw - BOX_W - MARGIN);
  const placeAbove = position.y > 190;
  const arrowLeft = Math.min(Math.max(position.x - left - 8, 14), BOX_W - 30);

  return createPortal(
    <div
      id="mini_switcher"
      className="fixed z-[99999] pointer-events-auto"
      style={{
        left,
        top: placeAbove ? position.y - 14 : position.y + 18,
        transform: placeAbove ? 'translateY(-100%)' : 'none',
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-[#E6E7E8] p-4 w-72 relative animate-drop-in">
        {/* Arrow menunjuk ke kursor */}
        <div
          className={`absolute w-4 h-4 bg-white border-[#E6E7E8] transform rotate-45 ${placeAbove ? '-bottom-2 border-r border-b' : '-top-2 border-l border-t'}`}
          style={{ left: arrowLeft }}
        />

        <p className="text-[15px] font-bold text-slate-700 mb-3 leading-relaxed">
          {message}
        </p>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onSwitch}
            className="flex-1 bg-blue-600 text-white text-xs font-display font-bold py-2 rounded-xl hover:bg-blue-700 transition uppercase shadow-sm"
          >
            Ya, Pindah!
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 bg-slate-100 text-slate-500 text-xs font-display font-bold py-2 rounded-xl hover:bg-slate-200 transition uppercase"
          >
            Batal
          </button>
        </div>

        {/* Progress bar */}
        <div className="mt-2 h-1 bg-slate-100 rounded-full overflow-hidden">
          <div
            id="switcher_progress"
            className={`h-full bg-blue-400 rounded-full ${progress === 100 ? 'no-transition' : ''}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}
