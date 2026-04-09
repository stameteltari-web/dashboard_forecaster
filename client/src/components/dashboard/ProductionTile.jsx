import React from 'react';

export default function ProductionTile({ 
  title, 
  subtitle, 
  type, 
  status, 
  todayData, 
  onAction, 
  onNav, 
  onPreview, 
  onPrint, 
  onSosmed, 
  onWhatsapp, 
  onApproveQC,
  accentColor = "blue"
}) {
  const isHarian = type === 'harian';
  const colorClass = accentColor === "indigo" ? "indigo" : "blue";
  
  return (
    <div className={`bg-white rounded-2xl border shadow-sm p-6 relative overflow-hidden group ${status.disabled ? 'opacity-70 grayscale border-slate-200' : 'border-slate-100'}`}>
      <div className={`absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-${colorClass}-50 to-transparent rounded-bl-[100px] -z-10 group-hover:from-${colorClass}-100 transition-colors`} />
      
      <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest mb-2 flex justify-between items-center">
        {title}
        <span className="text-[9px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full border">{subtitle}</span>
      </h3>
      <p className={`text-[10px] mb-5 italic ${status.disabled ? 'text-red-400 font-medium' : 'text-slate-500'}`}>
        {status.text}
      </p>

      {status.code === 'A' && (
        isHarian ? (
          <button onClick={onNav} className="w-full bg-blue-600 text-white font-black uppercase text-[10px] py-4 rounded-xl shadow-lg hover:bg-blue-700 transition active:scale-95">
            <i className="fas fa-plus-circle mr-2" /> BUAT PERINGATAN DINI HARI INI
          </button>
        ) : (
          <button disabled className="w-full bg-slate-100 text-slate-400 font-black uppercase text-[10px] py-4 rounded-xl cursor-not-allowed">
            <i className="fas fa-calendar-times mr-2" /> MENUNGGU JADWAL
          </button>
        )
      )}

      {status.code === 'B' && (
        isHarian ? (
          todayData && (
            <div className={`bg-${colorClass}-50 border border-${colorClass}-100 rounded-xl p-4`}>
              <div className="flex justify-between items-center mb-2">
                <span className={`text-[10px] font-bold text-${colorClass}-900`}>{todayData.tglId}</span>
                <span className="text-[9px] font-bold bg-white px-2 py-0.5 rounded text-slate-500">{todayData.forecaster}</span>
              </div>
              <div className="flex gap-2 mb-4">
                <span className={`text-[8px] font-black uppercase px-2 py-1 rounded border ${todayData.statusQC === 'QC PASS' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-red-100 text-red-700 border-red-200'}`}>
                   QC: {todayData.statusQC}
                </span>
                <span className="text-[8px] font-black uppercase px-2 py-1 rounded bg-slate-200 text-slate-600 border border-slate-300">
                   SOSMED: {todayData.statusSosmed}
                </span>
              </div>
              {todayData.statusQC !== 'QC PASS' && (
                <button onClick={() => onNav(todayData)} className={`w-full bg-white text-${colorClass}-600 border border-${colorClass}-200 font-black uppercase text-[9px] py-2.5 rounded-lg hover:bg-${colorClass}-600 hover:text-white transition shadow-sm mb-3`}>
                  <i className="fas fa-edit mr-2" /> Lanjutkan / Edit
                </button>
              )}
              <div className="flex gap-2">
                {todayData.statusQC !== 'QC PASS' && (
                  <button onClick={() => onApproveQC(todayData)} className="flex-1 bg-amber-500 text-white text-[8px] font-black uppercase py-2 rounded-lg hover:bg-amber-600 transition shadow-sm flex items-center justify-center gap-1.5">
                    <i className="fas fa-check-double" /> Set QC Pass
                  </button>
                )}
                <ActionButtons 
                  row={todayData} 
                  onPreview={onPreview} 
                  onPrint={onPrint} 
                  onSosmed={onSosmed} 
                  onWhatsapp={onWhatsapp} 
                />
              </div>
            </div>
          )
        ) : (
          <button onClick={() => onNav()} className="w-full bg-indigo-600 text-white font-black uppercase text-[10px] py-4 rounded-xl shadow-lg hover:bg-indigo-700 transition active:scale-95">
            <i className="fas fa-plus-circle mr-2" /> BUAT PROSPEK CUACA
          </button>
        )
      )}

      {status.code === 'C' && (
        isHarian ? (
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 text-center">
            <i className="fas fa-check-circle text-3xl text-emerald-500 mb-2" />
            <p className="text-[10px] font-bold text-emerald-800 uppercase mb-3">Semua Proses Selesai!</p>
            <button onClick={onNav} className="bg-emerald-600 text-white font-black uppercase text-[9px] py-2.5 px-4 rounded-lg shadow hover:bg-emerald-700 transition">
              BUAT ANTREAN H+1 <i className="fas fa-arrow-right ml-1" />
            </button>
          </div>
        ) : todayData && (
          <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4">
            <div className="flex justify-between items-center mb-2">
              <span className="text-[10px] font-bold text-indigo-900">{todayData.tglId}</span>
              <span className="text-[9px] font-bold bg-white px-2 py-0.5 rounded text-slate-500">{todayData.forecaster}</span>
            </div>
            <div className="flex gap-2 mb-4">
              <span className={`text-[8px] font-black uppercase px-2 py-1 rounded border ${todayData.statusQC === 'QC PASS' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-red-100 text-red-700 border-red-200'}`}>
                 QC: {todayData.statusQC}
              </span>
              <span className="text-[8px] font-black uppercase px-2 py-1 rounded bg-slate-200 text-slate-600 border border-slate-300">
                 SOSMED: {todayData.statusSosmed}
              </span>
            </div>
            {todayData.statusQC !== 'QC PASS' && (
              <button onClick={() => onNav(todayData)} className="w-full bg-white text-indigo-600 border border-indigo-200 font-black uppercase text-[9px] py-2.5 rounded-lg hover:bg-indigo-600 hover:text-white transition shadow-sm mb-3">
                <i className="fas fa-edit mr-2" /> Lanjutkan / Edit
              </button>
            )}
            <div className="flex gap-2">
              {todayData.statusQC !== 'QC PASS' && (
                <button onClick={() => onApproveQC(todayData)} className="flex-1 bg-amber-500 text-white text-[8px] font-black uppercase py-2 rounded-lg hover:bg-amber-600 transition shadow-sm flex items-center justify-center gap-1.5">
                  <i className="fas fa-check-double" /> Set QC Pass
                </button>
              )}
              <ActionButtons 
                row={todayData} 
                onPreview={onPreview} 
                onPrint={onPrint} 
                onSosmed={onSosmed} 
                onWhatsapp={onWhatsapp} 
              />
            </div>
          </div>
        )
      )}

      {status.code === 'D' && (
        <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-4 text-center">
          <i className="fas fa-check-circle text-3xl text-emerald-500 mb-2" />
          <p className="text-[10px] font-bold text-emerald-800 uppercase mb-3">Tugas Mingguan Selesai!</p>
          <div className="text-[8px] text-emerald-600 italic">Terus pantau kondisi cuaca terbaru.</div>
        </div>
      )}
    </div>
  );
}

function ActionButtons({ row, onPreview, onPrint, onSosmed, onWhatsapp }) {
  const isQcPass = row.statusQC === 'QC PASS';
  return (
    <>
      <button 
        onClick={() => onPreview(row)} 
        className="w-9 h-9 bg-teal-500 text-white rounded-lg hover:bg-teal-600 transition flex items-center justify-center shadow-sm"
        title="Preview"
      >
        <i className="fas fa-eye text-xs" />
      </button>
      <button 
        onClick={() => onPrint(row)} 
        disabled={!isQcPass}
        className={`w-9 h-9 rounded-lg transition flex items-center justify-center shadow-sm ${isQcPass ? 'bg-blue-500 text-white hover:bg-blue-600' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
        title={isQcPass ? "Cetak PDF" : "Butuh QC PASS untuk Cetak PDF"}
      >
        <i className="fas fa-file-pdf text-xs" />
      </button>
      <button 
        onClick={() => onSosmed(row)}
        disabled={!isQcPass}
        className={`w-9 h-9 rounded-lg transition flex items-center justify-center shadow-sm ${isQcPass ? 'bg-indigo-500 text-white hover:bg-indigo-600' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
        title="Kirim Sosmed"
      >
        <i className="fas fa-paper-plane text-xs" />
      </button>
      <button 
        onClick={() => onWhatsapp(row)}
        disabled={!isQcPass}
        className={`w-9 h-9 rounded-lg transition flex items-center justify-center shadow-sm ${isQcPass ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
        title="WhatsApp"
      >
        <i className="fab fa-whatsapp text-sm" />
      </button>
    </>
  );
}
