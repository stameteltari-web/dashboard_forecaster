import React from 'react';
import { ModalWrapper } from '../Modals';

export default function BatchSwitcherModal({ 
  isOpen, 
  onClose, 
  onEmptyOnly, 
  onMoveAll, 
  groupName, 
  targetCat,
  otherCatsCount 
}) {
  if (!isOpen) return null;

  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} zIndex="z-[10000]" overlayClass="bg-slate-900/40">
      <div className="bg-white rounded-2xl shadow-2xl border border-[#E6E7E8] w-full max-w-md overflow-hidden animate-zoom-in">
        <div className="p-6 text-center">
          <div className="w-16 h-16 bg-amber-50 text-amber-500 rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-amber-100 shadow-inner">
            <i className="fas fa-exclamation-triangle text-2xl" />
          </div>
          <h3 className="text-lg font-display font-bold text-slate-800 mb-2 uppercase tracking-tight">Konflik Wilayah</h3>
          <p className="text-sm text-slate-500 leading-relaxed mb-6">
            Beberapa kabupaten di <span className="font-bold text-slate-700">{groupName}</span> sudah terpilih di level peringatan lain. 
            Apa yang ingin Anda lakukan untuk level <span className="font-bold text-blue-600 underline underline-offset-4 decoration-2">{targetCat.toUpperCase()}</span>?
          </p>

          <div className="space-y-3">
            <button
              onClick={onMoveAll}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 px-4 rounded-2xl transition-all shadow-md active:scale-95 flex items-center justify-center gap-3"
            >
              <i className="fas fa-exchange-alt" />
              <span>Pindah dan Pilih Semua</span>
            </button>

            <button
              onClick={onEmptyOnly}
              className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3.5 px-4 rounded-2xl transition-all active:scale-95 flex items-center justify-center gap-3 border border-[#E6E7E8]"
            >
              <i className="fas fa-filter" />
              <span>Check Hanya yang Kosong</span>
            </button>

            <button
              onClick={onClose}
              className="w-full bg-white hover:bg-[#F5F7FA] text-slate-500 font-bold py-3 px-4 rounded-2xl transition-all text-[15px] uppercase tracking-wide mt-2"
            >
              Batal
            </button>
          </div>
        </div>
        
        <div className="bg-[#F5F7FA] px-6 py-3 text-xs text-slate-500 font-medium italic border-t border-[#E6E7E8] flex justify-center items-center gap-2">
           <i className="fas fa-info-circle"></i>
           Terdapat {otherCatsCount} kabupaten yang berkonflik.
        </div>
      </div>
    </ModalWrapper>
  );
}

