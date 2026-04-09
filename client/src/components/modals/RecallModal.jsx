import React from 'react';
import { ModalWrapper } from '../Modals';

export default function RecallModal({ isOpen, onEdit, onDashboard, onDismiss }) {
  if (!isOpen) return null;

  return (
    <ModalWrapper isOpen={isOpen} onClose={onDismiss} zIndex="z-[10000]" overlayClass="bg-slate-900/70">
      <div className="bg-white rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl border border-slate-100 animate-drop-in">
        <div className="p-8 text-center">
          <div className="w-16 h-16 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-database text-3xl" />
          </div>
          <h3 className="text-lg font-black text-slate-800 mb-2 uppercase tracking-tight">
            Data Ditemukan!
          </h3>
          <p className="text-sm text-slate-500 leading-relaxed px-4">
            Sudah ada data di tanggal ini. Apa yang ingin Master lakukan?
          </p>
        </div>

        <div className="border-t border-slate-100 divide-y divide-slate-50">
          <button
            onClick={onEdit}
            className="w-full px-6 py-4 text-xs font-black text-blue-600 hover:bg-blue-50 transition uppercase flex items-center justify-center gap-2"
          >
            <i className="fas fa-edit" /> Ya, Edit Data Ini
          </button>
          <button
            onClick={onDashboard}
            className="w-full px-6 py-4 text-xs font-black text-emerald-600 hover:bg-emerald-50 transition uppercase flex items-center justify-center gap-2"
          >
            <i className="fas fa-tachometer-alt" /> Langsung ke Monitoring
          </button>
          <button
            onClick={onDismiss}
            className="w-full px-6 py-4 text-xs font-black text-slate-400 hover:bg-slate-50 transition uppercase"
          >
            Abaikan
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
}
