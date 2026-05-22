import React, { useState } from 'react';
import { History, Search, CheckCircle2, Clock, Send, Eye, Download, Edit } from 'lucide-react';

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
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('Semua');

  const filteredData = data.filter(item => {
    const matchesSearch = item.tglId.includes(searchTerm) || item.forecaster.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = typeFilter === 'Semua' || item.type.toLowerCase() === typeFilter.toLowerCase();
    return matchesSearch && matchesType;
  });

  return (
    <div className="bg-white rounded-[2.5rem] border border-slate-200 shadow-sm overflow-hidden mb-12">
      <div className="p-6 border-b border-slate-100 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 bg-slate-50/30">
        <h2 className="text-sm font-black text-slate-700 uppercase tracking-[0.2em] flex items-center gap-2">
          <History size={20} className="text-blue-500" /> Arsip Seluruh Produk
        </h2>
        <div className="flex flex-wrap gap-3 w-full lg:w-auto">
          <div className="relative flex-1 lg:flex-none">
            <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text" 
              placeholder="Cari Tgl / Nama..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="text-[11px] font-bold bg-white border border-slate-200 pl-10 pr-4 py-2.5 rounded-2xl outline-none focus:border-blue-400 w-full lg:w-[250px] transition-all" 
             />
          </div>
          <select 
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="text-[11px] font-bold bg-white border border-slate-200 px-4 py-2.5 rounded-2xl outline-none hover:bg-slate-50 cursor-pointer"
          >
            <option value="Semua">Tipe: Semua</option>
            <option value="harian">Harian</option>
            <option value="mingguan">Mingguan</option>
            <option value="bandara">Bandara</option>
          </select>
          <button 
             onClick={onRefresh}
             className="bg-white border border-slate-200 text-slate-500 p-2.5 rounded-2xl hover:bg-slate-100 hover:text-blue-600 transition-all shadow-sm active:scale-95"
          >
             <i className={`fas fa-sync-alt text-sm ${loading ? 'animate-spin' : ''}`}></i>
          </button>
        </div>
      </div>
      
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-slate-50 text-slate-500 uppercase font-black text-[10px] tracking-[0.2em] border-b border-slate-100">
            <tr>
              <th className="py-5 px-8">Tgl Produksi</th>
              <th className="py-5 px-8">Pembuat</th>
              <th className="py-5 px-8 text-center">Jenis Produk</th>
              <th className="py-5 px-8 text-center">QC Status</th>
              <th className="py-5 px-8 text-center">Sosmed</th>
              <th className="py-5 px-8 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredData.length === 0 ? (
               <tr>
                 <td colSpan="6" className="py-12 text-center text-xs font-bold text-slate-400 uppercase tracking-widest italic">
                   {loading ? 'Memuat data...' : 'Belum ada data produksi.'}
                 </td>
               </tr>
            ) : filteredData.map((row, i) => (
              <tr key={i} className="group hover:bg-blue-50/40 transition-colors">
                <td className="py-5 px-8 font-black text-[11px] text-slate-800 tracking-tight">{row.tglId}</td>
                <td className="py-5 px-8 text-[11px] font-bold text-slate-600 uppercase italic tracking-tighter">{row.forecaster}</td>
                <td className="py-5 px-8 text-center">
                  <span className={`text-[9px] font-black tracking-[0.2em] px-3.5 py-1.5 rounded-xl border-2 uppercase ${row.type === 'harian' ? 'bg-blue-50 text-blue-600 border-blue-100' : 'bg-indigo-50 text-indigo-600 border-indigo-100'}`}>
                    {row.type}
                  </span>
                </td>
                <td className="py-5 px-8 text-center">
                  {row.statusQC === 'QC PASS' ? (
                     <span className="text-[10px] font-black px-4 py-1.5 rounded-full border flex items-center justify-center gap-2 mx-auto w-fit shadow-sm bg-emerald-50 text-emerald-600 border-emerald-100">
                        <CheckCircle2 size={14}/> QC PASS
                     </span>
                  ) : (
                     <button onClick={() => onApproveQC(row)} className="text-[10px] font-black px-4 py-1.5 rounded-full border flex items-center justify-center gap-2 mx-auto w-fit shadow-sm bg-amber-50 text-amber-600 border-amber-100 hover:bg-amber-100 active:scale-95 transition-all">
                        <Clock size={14}/> NEED QC
                     </button>
                  )}
                </td>
                <td className="py-5 px-8 text-center">
                  <StatusBadge status={row.statusSosmed} onClick={() => onSosmed(row)} row={row} />
                </td>
                <td className="py-5 px-8">
                  <div className="flex justify-center gap-3">
                     {!row.statusQC || row.statusQC !== 'QC PASS' ? (
                       <button onClick={() => onNav(row)} className="w-10 h-10 rounded-xl bg-white text-slate-500 hover:bg-amber-500 hover:text-white transition-all shadow-sm border border-slate-200 flex items-center justify-center active:scale-95"><Edit size={18} /></button>
                     ): null}
                     <button onClick={() => onPreview(row)} className="w-10 h-10 rounded-xl bg-white text-slate-500 hover:bg-[#002d5e] hover:text-white transition-all shadow-sm border border-slate-200 flex items-center justify-center active:scale-95"><Eye size={18} /></button>
                     <button onClick={() => onPrint(row)} disabled={row.statusQC !== 'QC PASS'} className={`w-10 h-10 rounded-xl transition-all shadow-sm border flex items-center justify-center active:scale-95 ${row.statusQC === 'QC PASS' ? 'bg-white text-slate-500 hover:bg-emerald-600 hover:text-white border-slate-200' : 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed opacity-50'}`}><Download size={18} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusBadge({ status, onClick, row }) {
  const isQcPass = row.statusQC === 'QC PASS';

  if (status === 'Terkirim') {
    return (
      <div className="w-9 h-9 rounded-xl flex items-center justify-center mx-auto transition-all shadow-sm bg-emerald-100 text-emerald-600" title="Terkirim">
         <Send size={16} />
      </div>
    );
  }

  if (status === 'Sending' || status === 'On Process') {
    return (
      <div className="w-9 h-9 rounded-xl flex items-center justify-center mx-auto transition-all shadow-sm bg-indigo-100 text-indigo-600" title="Processing...">
         <i className="fas fa-circle-notch fa-spin text-sm"></i>
      </div>
    );
  }

  if (status === 'Gagal' || status === 'ERROR') {
    return (
      <button onClick={onClick} className="w-9 h-9 rounded-xl flex items-center justify-center mx-auto transition-all shadow-sm bg-red-100 text-red-600 hover:bg-red-500 hover:text-white active:scale-95" title="ERROR / Coba Lagi">
         <i className="fas fa-exclamation-triangle text-sm"></i>
      </button>
    );
  }

  // Clickable if QC PASS, otherwise disabled
  return (
    <button 
      onClick={onClick} 
      disabled={!isQcPass} 
      className={`w-9 h-9 rounded-xl flex items-center justify-center mx-auto transition-all shadow-sm ${isQcPass ? 'bg-sky-100 text-sky-600 hover:bg-sky-500 hover:text-white active:scale-95 cursor-pointer' : 'bg-slate-100 text-slate-300 cursor-not-allowed'}`} 
      title={isQcPass ? "Kirim Sosmed" : "Menunggu QC PASS"}
    >
       <Send size={16} />
    </button>
  );
}
