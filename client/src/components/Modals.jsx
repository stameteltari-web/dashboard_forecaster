import React from 'react';
import { createPortal } from 'react-dom';

// Highly flexible generic modal wrapper
export const ModalWrapper = ({ isOpen, onClose, children, overlayClass, zIndex = 'z-[10000]' }) => {
  if (!isOpen) return null;

  return createPortal(
    <div 
      onClick={onClose}
      className={`fixed inset-0 flex items-center justify-center p-4 ${zIndex} ${overlayClass || 'bg-slate-900/70'}`}
    >
      <div onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body
  );
};

export const StatusModal = ({ isOpen, title, message, onClose, onRedirect, showRedirect }) => {
  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} zIndex="z-[10000]" overlayClass="bg-slate-900/70">
      <div className="bg-white rounded-3xl max-w-sm w-full p-8 text-center shadow-2xl border-t-8 border-emerald-500 animate-drop-in">
        <div className="text-5xl text-emerald-500 mb-4">
          <i className="fas fa-check-circle"></i>
        </div>
        <h3 className="text-xl font-black mb-2 text-slate-800 tracking-tight">{title}</h3>
        <p className="text-slate-500 text-sm mb-8 leading-relaxed font-medium">{message}</p>
        
        {showRedirect && (
          <div className="flex flex-col gap-2">
            <button
              onClick={onRedirect}
              className="w-full bg-blue-600 text-white font-bold py-4 rounded-2xl uppercase text-xs shadow-lg"
            >
              Buka Dashboard Monitoring
            </button>
          </div>
        )}
        <button
          onClick={onClose}
          className="w-full bg-slate-100 text-slate-500 font-bold py-3 rounded-2xl uppercase text-[10px] mt-2"
        >
          Tetap di Form
        </button>
      </div>
    </ModalWrapper>
  );
};

export const PreviewModal = ({ isOpen, onClose, onDownload, periodLabel, forecasterName, timestampLabel, dinamikaAtm, himbauanWaspada, children, statusQC = 'NEED QC' }) => {
  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} zIndex="z-[10000]" overlayClass="bg-slate-900/90">
      <div className="bg-slate-200 rounded-3xl w-full max-w-5xl max-h-[95vh] flex flex-col shadow-2xl overflow-hidden animate-drop-in">
        <div className="p-4 bg-white border-b flex justify-between items-center px-8">
          <div className="flex items-center gap-2 text-slate-500">
            <i className="fas fa-eye text-lg"></i>
            <span className="font-black uppercase text-xs italic tracking-widest">
              Technical Preview & QC
            </span>
          </div>
          <div className="flex gap-2">
            <button
              onClick={onDownload}
              className="bg-emerald-600 text-white px-6 py-2 rounded-xl text-xs font-black shadow-md flex items-center gap-2 transition hover:scale-105 active:scale-95"
            >
              <i className="fas fa-cloud-download-alt"></i> DOWNLOAD & SIMPAN
            </button>
            <button
              onClick={onClose}
              className="bg-slate-100 text-slate-500 px-4 py-2 rounded-xl text-xs font-bold hover:bg-slate-200 uppercase transition"
            >
              Batal
            </button>
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto p-12 bg-slate-500/50 flex justify-center custom-scrollbar">
            <div
              id="doc_render_area"
              className="bg-white p-12 shadow-2xl mx-auto w-[800px] h-auto min-h-[1050px] relative flex flex-col"
              style={{ backgroundColor: '#ffffff', color: '#000000' }}
            >
              <div 
                className="watermark" 
                style={{ 
                  color: statusQC === 'QC PASS' ? 'rgba(22, 163, 74, 0.12)' : 'rgba(220, 38, 38, 0.12)' 
                }}
              >
                {statusQC}
              </div>
              <h4 className="text-center font-bold underline text-[12px] mb-6 uppercase" style={{ color: '#000000' }}>
                PERINGATAN DINI CUACA WILAYAH NUSA TENGGARA TIMUR
                <br />
                <span>{periodLabel || '--'}</span>
              </h4>
              
              <div id="prev_table_area" style={{ backgroundColor: '#ffffff' }}>
                {children}
              </div>
              
              <div className="mt-8 text-[11px] space-y-4 text-left">
                <div>
                  <p className="font-bold underline italic uppercase" style={{ color: '#1e3a8a' }}>
                    Dinamika Atmosfer:
                  </p>
                  <div className="pl-2" style={{ color: '#000000' }}>
                    {dinamikaAtm && dinamikaAtm.map((item, idx) => (
                        <div key={idx} className="mb-1">{item}</div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="font-bold underline italic uppercase" style={{ color: '#1e3a8a' }}>
                    Himbauan Waspada:
                  </p>
                  <div className="pl-2" style={{ color: '#000000' }}>
                    {himbauanWaspada && himbauanWaspada.map((item, idx) => (
                        <div key={idx} className="mb-1">{item}</div>
                    ))}
                  </div>
                </div>
              </div>
              
              <div className="mt-12 border-t pt-4 flex justify-between items-end text-[10px] italic" style={{ color: '#4b5563', borderColor: '#e5e7eb' }}>
                <div>
                  FORECASTER: <span className="font-bold">{forecasterName || '--'}</span>
                </div>
                <div>{timestampLabel || '--'}</div>
              </div>
            </div>
        </div>
      </div>
    </ModalWrapper>
  );
};

export const LoadingModal = ({ isOpen }) => {
  return (
    <ModalWrapper isOpen={isOpen} zIndex="z-[20000]" overlayClass="bg-slate-900/40">
      <div className="bg-white p-6 rounded-3xl shadow-2xl flex items-center gap-4 border-t-4 border-blue-600">
        <i className="fas fa-circle-notch fa-spin text-3xl text-blue-600"></i>
        <span className="font-black text-slate-700 uppercase text-[10px] tracking-widest">
          Sinkronisasi...
        </span>
      </div>
    </ModalWrapper>
  );
};

export const InitialLoader = ({ isLoading }) => {
  return (
    <div className={`fixed inset-0 z-[20000] bg-white flex flex-col items-center justify-center transition-opacity duration-500 ${!isLoading ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
        <div className="relative">
            <div className="w-20 h-20 border-4 border-slate-100 border-t-indigo-600 rounded-full animate-spin"></div>
            {/* Shortened logo path for brevity in loading as requested, or keep the massive SVG here if desired. Using a placeholder or the small SVG for now */}
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 160 199" className="absolute inset-0 m-auto w-10 h-10 animate-pulse">
                <path fill="#0000CD" d="M78.62.023c-.047.046-.892.125-1.877.172-.986.062-2.472.14-3.285.172-.814.047-1.909.156-2.425.234s-1.783.25-2.816.391-2.08.313-2.346.391c-.25.079-.892.188-1.408.25-.516.048-1.001.157-1.095.22-.078.062-.407.156-.704.203"></path>
            </svg>
        </div>
        <p className="mt-4 text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 animate-pulse">
          Initializing Portal...
        </p>
    </div>
  );
}

export const TemplateModal = ({ isOpen, onClose, titleLabel, onSearch, templateResults }) => {
  return (
    <ModalWrapper isOpen={isOpen} onClose={onClose} zIndex="z-[10000]" overlayClass="bg-slate-900/70">
      <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl p-6 animate-drop-in">
        <div className="flex justify-between items-center mb-4 border-b pb-2">
          <h3 className="font-black text-slate-700 uppercase text-sm tracking-widest">
            {titleLabel || 'Pilih Template'}
          </h3>
          <button
            onClick={onClose}
            className="text-slate-400 text-2xl hover:text-red-500 transition"
          >
            <i className="fas fa-times-circle"></i>
          </button>
        </div>
        <input
          type="text"
          placeholder="Cari narasi..."
          className="w-full border-2 border-slate-100 p-3 rounded-2xl mb-4 outline-none focus:border-blue-500 font-medium transition"
          onChange={(e) => onSearch(e.target.value)}
        />
        <div className="space-y-1 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
          {templateResults}
        </div>
      </div>
    </ModalWrapper>
  );
};

export const ConfirmModal = ({ isOpen, title, message, onConfirm, onCancel, confirmText = 'Ya, Hapus', cancelText = 'Batal', type = 'danger' }) => {
  const accentColor = type === 'danger' ? 'red' : 'blue';
  const icon = type === 'danger' ? 'fa-trash-alt' : 'fa-question-circle';

  return (
    <ModalWrapper isOpen={isOpen} onClose={onCancel} zIndex="z-[20000]" overlayClass="bg-slate-900/80">
      <div className="bg-white rounded-[32px] max-w-sm w-full p-8 text-center shadow-2xl animate-drop-in border-t-8 border-slate-100 relative overflow-hidden">
        {/* Decorative background element */}
        <div className={`absolute top-0 right-0 w-32 h-32 bg-${accentColor}-50 rounded-bl-[100px] -z-10 opacity-50`} />
        
        <div className={`w-20 h-20 bg-${accentColor}-50 text-${accentColor}-500 rounded-3xl flex items-center justify-center text-3xl mx-auto mb-6 shadow-inner border border-${accentColor}-100/50`}>
          <i className={`fas ${icon}`}></i>
        </div>
        
        <h3 className="text-xl font-black mb-2 text-slate-800 tracking-tight uppercase">{title}</h3>
        <p className="text-slate-500 text-xs mb-8 leading-relaxed font-bold px-4">{message}</p>
        
        <div className="flex flex-col gap-3">
          <button
            onClick={onConfirm}
            className={`w-full bg-${accentColor}-600 hover:bg-${accentColor}-700 text-white font-black py-4 rounded-2xl uppercase text-[10px] tracking-widest shadow-lg shadow-${accentColor}-200 transition-all active:scale-95`}
          >
            {confirmText}
          </button>
          <button
            onClick={onCancel}
            className="w-full bg-slate-100 hover:bg-slate-200 text-slate-500 font-black py-4 rounded-2xl uppercase text-[10px] tracking-widest transition-all active:scale-95"
          >
            {cancelText}
          </button>
        </div>
      </div>
    </ModalWrapper>
  );
};

