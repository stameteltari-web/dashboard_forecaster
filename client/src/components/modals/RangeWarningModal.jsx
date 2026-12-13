import React from 'react';
import { ModalWrapper } from '../Modals';

export default function RangeWarningModal({ isOpen, onClose, onChoice, newPill }) {
  if (!isOpen) return null;

  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} zIndex="z-[10000]" overlayClass="bg-slate-900/70">
      <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl border border-[#E6E7E8] overflow-hidden animate-drop-in">
        <div className="p-6 text-center">
          <div className="w-16 h-16 bg-amber-50 text-amber-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-exclamation-triangle text-3xl"></i>
          </div>
          <h3 className="text-lg font-display font-bold text-slate-800 mb-2 uppercase tracking-tight">
            Ubah Rentang Cuaca?
          </h3>
          <p className="text-sm text-slate-500 leading-relaxed px-2">
            Master memilih <b>{newPill}</b> di luar rentang saat ini. Apa yang ingin Master lakukan dengan pilihan ini?
          </p>
        </div>

        <div className="flex flex-col border-t border-slate-50">
          <button
            onClick={() => onChoice('replaceA')}
            className="w-full px-4 py-3.5 text-xs font-display font-bold text-blue-600 hover:bg-blue-50 transition border-b border-slate-50 text-left flex items-center gap-3"
          >
            <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center text-blue-500"><i className="fas fa-arrow-left text-xs"></i></div>
            Jadikan Rentang Awal Baru
          </button>
          
          <button
            onClick={() => onChoice('replaceB')}
            className="w-full px-4 py-3.5 text-xs font-display font-bold text-blue-600 hover:bg-blue-50 transition border-b border-slate-50 text-left flex items-center gap-3"
          >
            <div className="w-6 h-6 bg-blue-100 rounded-full flex items-center justify-center text-blue-500"><i className="fas fa-arrow-right text-xs"></i></div>
            Jadikan Rentang Akhir Baru
          </button>
          
          <button
            onClick={() => onChoice('reset')}
            className="w-full px-4 py-3.5 text-xs font-display font-bold text-[#60A945] hover:bg-[#8DC341]/10 transition border-b border-slate-50 text-left flex items-center gap-3"
          >
            <div className="w-6 h-6 bg-[#8DC341]/20 rounded-full flex items-center justify-center text-[#60A945]"><i className="fas fa-sync text-xs"></i></div>
            Reset, Jadikan Pilihan Tunggal
          </button>
          
          <button
            onClick={onClose}
            className="w-full px-4 py-4 text-xs font-display font-bold text-slate-500 hover:bg-[#F5F7FA] hover:text-red-500 transition uppercase text-center bg-slate-50/50"
          >
            Batalkan
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
}
