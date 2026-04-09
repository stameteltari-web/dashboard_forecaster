import React from 'react';
import { createPortal } from 'react-dom';

export default function MiniSwitcher({ isOpen, position, message, onSwitch, onCancel, progress }) {
  if (!isOpen) return null;

  return createPortal(
    <div
      id="mini_switcher"
      className="fixed z-[99999] animate-drop-in pointer-events-auto"
      style={{ left: position.x, top: position.y }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 p-4 w-72 relative">
        {/* Arrow */}
        <div className="absolute -bottom-2 left-5 w-4 h-4 bg-white border-r border-b border-slate-200 transform rotate-45" />

        <p className="text-[11px] font-bold text-slate-700 mb-3 leading-relaxed">
          {message}
        </p>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onSwitch}
            className="flex-1 bg-blue-600 text-white text-[10px] font-black py-2 rounded-xl hover:bg-blue-700 transition uppercase shadow-sm"
          >
            Ya, Pindah!
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 bg-slate-100 text-slate-500 text-[10px] font-black py-2 rounded-xl hover:bg-slate-200 transition uppercase"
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
