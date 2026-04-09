import React from 'react';

export default function ArsipTable({ 
  data, 
  loading, 
  onRefresh, 
  onPreview, 
  onPrint, 
  onNav, 
  onSosmed, 
  onWhatsapp, 
  onApproveQC 
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div className="p-5 border-b border-slate-50 flex justify-between items-center bg-slate-50/50">
        <h2 className="text-sm font-black text-slate-700 uppercase tracking-widest flex items-center gap-2">
          <i className="fas fa-history text-blue-500" /> Arsip Seluruh Produk
        </h2>
        <button 
          onClick={onRefresh}
          className="w-8 h-8 rounded-full bg-white border shadow-sm flex items-center justify-center text-slate-400 hover:text-blue-600 transition"
        >
          <i className={`fas fa-sync-alt ${loading ? 'animate-spin text-blue-500' : ''}`} />
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-slate-100 text-slate-500 uppercase font-black text-[9px] tracking-widest">
            <tr>
              <th className="py-3 px-5">Tgl Peringatan</th>
              <th className="py-3 px-5">Pembuat</th>
              <th className="py-3 px-5 text-center">Tipe Form</th>
              <th className="py-3 px-5 text-center">Status QC</th>
              <th className="py-3 px-5 text-center">Status Sosmed</th>
              <th className="py-3 px-5 text-center">Aksi Lanjutan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {data.length === 0 ? (
              <tr>
                <td colSpan="6" className="py-8 text-center text-xs text-slate-400 italic">
                  {loading ? 'Memuat data...' : 'Belum ada data produksi apapun.'}
                </td>
              </tr>
            ) : (
              data.map((row, i) => (
                <tr key={`${i}-${row.tglId}`} className="hover:bg-slate-50 transition">
                  <td className="py-3 px-5 font-bold text-[11px] text-slate-700">{row.tglId}</td>
                  <td className="py-3 px-5 text-[10px] font-medium text-slate-600">{row.forecaster}</td>
                  <td className="py-3 px-5 text-center">
                    <span className={`text-[8px] font-black tracking-widest px-2 py-1 rounded border ${row.type === 'harian' ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-indigo-50 text-indigo-600 border-indigo-200'}`}>
                      {row.type.toUpperCase()}
                    </span>
                  </td>
                  <td className="py-3 px-5 text-center">
                     {row.statusQC === 'QC PASS' 
                       ? <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-1 rounded border border-emerald-100"><i className="fas fa-check-circle mr-1" /> QC PASS</span>
                       : (
                          <button onClick={() => onApproveQC(row)} className="text-[9px] bg-red-100 text-red-700 border border-red-200 px-2 py-1 rounded-lg font-black uppercase hover:bg-red-600 hover:text-white transition shadow-sm">
                            <i className="fas fa-exclamation-triangle mr-1" /> NEED QC
                          </button>
                       )
                     }
                  </td>
                  <td className="py-3 px-5 text-center">
                    <StatusBadge status={row.statusSosmed} onClick={() => onSosmed(row)} />
                  </td>
                  <td className="py-3 px-5">
                    <div className="flex justify-center gap-1.5">
                      <RowActions 
                        row={row} 
                        onNav={onNav} 
                        onPreview={onPreview} 
                        onPrint={onPrint} 
                        onSosmed={onSosmed} 
                        onWhatsapp={onWhatsapp} 
                      />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusBadge({ status, onClick }) {
  if (status === 'Terkirim') {
    return <span className="text-[9px] font-black uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-100 flex items-center justify-center gap-1 mx-auto w-fit"><i className="fas fa-check-circle" /> TERKIRIM</span>;
  }
  if (status === 'Sending' || status === 'On Process') {
    return <span className="text-[9px] font-black uppercase tracking-wider text-indigo-500 bg-indigo-50 px-2 py-1 rounded-lg border border-indigo-100 flex items-center justify-center gap-1 mx-auto w-fit"><i className="fas fa-circle-notch fa-spin" /> {status === 'On Process' ? 'PROCESSING' : 'SENDING'}</span>;
  }
  if (status === 'Ready for QC') {
    return <button onClick={onClick} className="text-[9px] font-black uppercase tracking-wider text-white bg-emerald-500 hover:bg-emerald-600 px-3 py-1.5 rounded-lg shadow-sm flex items-center justify-center gap-1.5 mx-auto w-fit transition-all active:scale-95"><i className="fas fa-eye" /> READY FOR QC</button>;
  }
  if (status === 'Gagal' || status === 'ERROR') {
    return <span className="text-[9px] font-black uppercase tracking-wider text-red-500 bg-red-50 px-2 py-1 rounded-lg border border-red-100 flex items-center justify-center gap-1 mx-auto w-fit"><i className="fas fa-times-circle" /> {status === 'ERROR' ? 'ERROR N8N' : 'GAGAL'}</span>;
  }
  return <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 bg-slate-50 px-2 py-1 rounded-lg border border-slate-100 flex items-center justify-center gap-1 mx-auto w-fit"><i className="fas fa-clock" /> BELUM TERKIRIM</span>;
}

function RowActions({ row, onNav, onPreview, onPrint, onSosmed, onWhatsapp }) {
  const isQcPass = row.statusQC === 'QC PASS';
  return (
    <>
      {!isQcPass && (
        <button onClick={() => onNav(row)} className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 hover:bg-emerald-500 hover:text-white transition flex items-center justify-center" title="Buka / Edit">
          <i className="fas fa-edit text-[10px]" />
        </button>
      )}
      <button onClick={() => onPreview(row)} className="w-7 h-7 rounded-lg bg-teal-50 text-teal-600 border border-teal-100 hover:bg-teal-500 hover:text-white transition flex items-center justify-center" title="Preview Mode">
        <i className="fas fa-eye text-[10px]" />
      </button>
      <button onClick={() => onPrint(row)} disabled={!isQcPass} className={`w-7 h-7 rounded-lg transition flex items-center justify-center border ${isQcPass ? 'bg-blue-50 text-blue-600 border-blue-100 hover:bg-blue-500 hover:text-white' : 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed'}`} title="Download PDF">
        <i className="fas fa-file-pdf text-[10px]" />
      </button>
      {isQcPass && row.statusSosmed !== 'Terkirim' && (
        <>
          <button onClick={() => onSosmed(row)} className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 hover:bg-indigo-500 hover:text-white transition flex items-center justify-center" title="Kirim Sosmed">
            <i className="fas fa-paper-plane text-[10px]" />
          </button>
          <button onClick={() => onWhatsapp(row)} className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 hover:bg-emerald-500 hover:text-white transition flex items-center justify-center" title="Kirim WhatsApp">
            <i className="fab fa-whatsapp text-[11px]" />
          </button>
        </>
      )}
    </>
  );
}
