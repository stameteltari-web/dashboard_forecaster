import React from 'react';
import { ModalWrapper } from '../Modals';

export default function RangeWarningModal({ isOpen, onClose, onChoice, newPill }) {
  if (!isOpen) return null;

  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} zIndex="z-[10000]" overlayClass="bg-slate-900/70">
      <div className="bg-white rounded-3xl max-w-sm w-full shadow-2xl border border-slate-100 overflow-hidden animate-drop-in">
        <div className="p-6 text-center">
          <div className="w-16 h-16 bg-amber-50 text-amber-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-exclamation-triangle text-3xl"></i>
          </div>
          <h3 className="text-lg font-black text-slate-800 mb-2 uppercase tracking-tight">
            Ubah Rentang Cuaca?
          </h3>
          <p className="text-sm text-slate-500 leading-relaxed px-2">
            Master memilih <b>{newPill}</b> di luar rentang saat ini. Apa yang ingin Master lakukan dengan pilihan ini?
          </p>
        </div>

        <div className="flex flex-col border-t border-slate-50">
          <button
            onClick={() => onChoice('replaceA')}
            className="w-full px-4 py-3.5 text-xs font-black text-blue-600 hover:bg-blue-50 transition border-b border-slate-50 text-left flex items-center gap-3"
          >
            <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center text-blue-500"><i className="fas fa-arrow-left text-[10px]"></i></div>
            Jadikan Rentang Awal Baru
          </button>
          
          <button
            onClick={() => onChoice('replaceB')}
            className="w-full px-4 py-3.5 text-xs font-black text-blue-600 hover:bg-blue-50 transition border-b border-slate-50 text-left flex items-center gap-3"
          >
            <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center text-blue-500"><i className="fas fa-arrow-right text-[10px]"></i></div>
            Jadikan Rentang Akhir Baru
          </button>
          
          <button
            onClick={() => onChoice('reset')}
            className="w-full px-4 py-3.5 text-xs font-black text-emerald-600 hover:bg-emerald-50 transition border-b border-slate-50 text-left flex items-center gap-3"
          >
            <div className="w-6 h-6 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-500"><i className="fas fa-sync text-[10px]"></i></div>
            Reset, Jadikan Pilihan Tunggal
          </button>
          
          <button
            onClick={onClose}
            className="w-full px-4 py-4 text-xs font-black text-slate-400 hover:bg-slate-50 hover:text-red-500 transition uppercase text-center bg-slate-50/50"
          >
            Batalkan
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
}
