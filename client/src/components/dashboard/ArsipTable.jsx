import React, { useState, useMemo } from 'react';
import {
  History,
  Search,
  CheckCircle2,
  Clock,
  Send,
  Eye,
  Download,
  Edit,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export default function ArsipTable({
  data,
  loading,
  onRefresh,
  onPreview,
  onPrint,
  onNav,
  onSosmed,
  onApproveQC,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('Semua');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const filteredData = useMemo(() => {
    return data.filter((item) => {
      const matchesSearch =
        item.tglId.includes(searchTerm) ||
        item.forecaster.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType =
        typeFilter === 'Semua' || item.type.toLowerCase() === typeFilter.toLowerCase();
      return matchesSearch && matchesType;
    });
  }, [data, searchTerm, typeFilter]);

  const totalItems = filteredData.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedData = filteredData.slice(startIdx, startIdx + pageSize);

  const visiblePages = useMemo(() => {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (safePage <= 3) return [1, 2, 3, 4, totalPages];
    if (safePage >= totalPages - 2) {
      return [1, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }
    return [1, safePage - 1, safePage, safePage + 1, totalPages];
  }, [safePage, totalPages]);

  return (
    <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 bg-[#182168]/[0.03]">
        <h2 className="text-xs font-black text-[#182168] uppercase tracking-[0.18em] flex items-center gap-2">
          <History size={16} className="text-[#1A499A]" /> Arsip Seluruh Produk
        </h2>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-none">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari Tgl / Nama..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="text-[15px] font-bold bg-white border border-[#E6E7E8] pl-8 pr-3 py-1.5 rounded-xl outline-none focus:border-[#1A499A] w-full sm:w-[190px] transition-all"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="text-[15px] font-bold bg-white border border-[#E6E7E8] px-3 py-1.5 rounded-xl outline-none hover:bg-slate-50 cursor-pointer"
          >
            <option value="Semua">Tipe: Semua</option>
            <option value="harian">Harian</option>
            <option value="mingguan">Mingguan</option>
            <option value="bandara">Bandara</option>
          </select>
          <button
            onClick={onRefresh}
            className="bg-white border border-[#E6E7E8] text-slate-500 px-2.5 py-1.5 rounded-xl hover:bg-slate-100 hover:text-[#1A499A] transition-all shadow-xs active:scale-95"
            title="Segarkan Data"
          >
            <i className={`fas fa-sync-alt text-xs ${loading ? 'animate-spin' : ''}`}></i>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs whitespace-nowrap">
          <thead className="bg-slate-50 text-[#182168]/70 uppercase font-black text-[10px] tracking-[0.15em] border-b border-[#E6E7E8]">
            <tr>
              <th className="py-2.5 px-4">Tgl Produksi</th>
              <th className="py-2.5 px-4">Pembuat</th>
              <th className="py-2.5 px-4 text-center">Jenis Produk</th>
              <th className="py-2.5 px-4 text-center">QC Status</th>
              <th className="py-2.5 px-4 text-center">Sosmed</th>
              <th className="py-2.5 px-4 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paginatedData.length === 0 ? (
              <tr>
                <td
                  colSpan="6"
                  className="py-8 text-center text-xs font-bold text-slate-400 uppercase tracking-widest italic"
                >
                  {loading ? 'Memuat data...' : 'Belum ada data produksi.'}
                </td>
              </tr>
            ) : (
              paginatedData.map((row, i) => (
                <tr key={`${row.type}-${row.tglId}-${i}`} className="group hover:bg-[#4D99D3]/5 transition-colors">
                  <td className="py-2 px-4 font-black text-[15px] text-[#182168] tracking-tight">
                    {row.tglId}
                  </td>
                  <td className="py-2 px-4 text-[15px] font-bold text-slate-600 uppercase italic tracking-tighter">
                    {row.forecaster}
                  </td>
                  <td className="py-2 px-4 text-center">
                    <span
                      className={`text-[10px] font-black tracking-[0.15em] px-2.5 py-0.5 rounded-lg border uppercase ${
                        row.type === 'harian'
                          ? 'bg-[#4D99D3]/15 text-[#1A499A] border-[#4D99D3]/30'
                          : row.type === 'bandara'
                            ? 'bg-[#8DC341]/15 text-[#60A945] border-[#60A945]/30'
                            : 'bg-[#182168]/10 text-[#182168] border-[#182168]/20'
                      }`}
                    >
                      {row.type}
                    </span>
                  </td>
                  <td className="py-2 px-4 text-center">
                    {row.statusQC === 'QC PASS' ? (
                      <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full border inline-flex items-center justify-center gap-1 shadow-xs bg-[#8DC341]/15 text-[#60A945] border-[#60A945]/30">
                        <CheckCircle2 size={11} /> QC PASS
                      </span>
                    ) : (
                      <button
                        onClick={() => onApproveQC(row)}
                        className="text-[10px] font-black px-2.5 py-0.5 rounded-full border inline-flex items-center justify-center gap-1 shadow-xs bg-[#FAC016]/20 text-[#7F4924] border-[#FAC016]/50 hover:bg-[#FAC016]/35 active:scale-95 transition-all"
                      >
                        <Clock size={11} className="text-[#F36821]" /> NEED QC
                      </button>
                    )}
                  </td>
                  <td className="py-2 px-4 text-center">
                    <StatusBadge status={row.statusSosmed} onClick={() => onSosmed(row)} row={row} />
                  </td>
                  <td className="py-2 px-4">
                    <div className="flex justify-center gap-1">
                      {!row.statusQC || row.statusQC !== 'QC PASS' ? (
                        <button
                          onClick={() => onNav(row)}
                          className="w-7 h-7 rounded-lg bg-white text-slate-500 hover:bg-[#F36821] hover:text-white transition-all shadow-xs border border-[#E6E7E8] flex items-center justify-center active:scale-95"
                          title="Edit"
                        >
                          <Edit size={13} />
                        </button>
                      ) : null}
                      <button
                        onClick={() => onPreview(row)}
                        className="w-7 h-7 rounded-lg bg-white text-slate-500 hover:bg-[#182168] hover:text-white transition-all shadow-xs border border-[#E6E7E8] flex items-center justify-center active:scale-95"
                        title="Preview"
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        onClick={() => onPrint(row)}
                        disabled={row.statusQC !== 'QC PASS'}
                        className={`w-7 h-7 rounded-lg transition-all shadow-xs border flex items-center justify-center active:scale-95 ${
                          row.statusQC === 'QC PASS'
                            ? 'bg-white text-slate-500 hover:bg-[#60A945] hover:text-white border-[#E6E7E8]'
                            : 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed opacity-50'
                        }`}
                        title="Unduh / Cetak"
                      >
                        <Download size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-2.5 bg-slate-50/80 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-[15px]">
        <div className="flex items-center gap-2 text-slate-500 font-semibold">
          <span>Tampilkan</span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="bg-white border border-[#E6E7E8] rounded-lg px-2 py-1 text-[15px] font-black text-[#182168] outline-none focus:border-[#1A499A] cursor-pointer"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
          <span>
            • {totalItems === 0 ? '0' : `${startIdx + 1}–${Math.min(startIdx + pageSize, totalItems)}`} dari{' '}
            <strong className="text-[#182168]">{totalItems}</strong> data
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="w-7 h-7 rounded-lg border border-[#E6E7E8] bg-white text-slate-600 hover:bg-[#1A499A] hover:text-white disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center transition-colors"
            title="Sebelumnya"
          >
            <ChevronLeft size={14} />
          </button>

          {visiblePages.map((pageNum, idx) => {
            const prev = visiblePages[idx - 1];
            const showEllipsis = prev && pageNum - prev > 1;
            return (
              <React.Fragment key={pageNum}>
                {showEllipsis && <span className="px-1 text-slate-400">...</span>}
                <button
                  type="button"
                  onClick={() => setCurrentPage(pageNum)}
                  className={`min-w-[28px] h-7 px-1.5 rounded-lg text-[10px] font-black transition-colors border ${
                    pageNum === safePage
                      ? 'bg-[#182168] text-white border-[#182168]'
                      : 'bg-white text-slate-600 border-[#E6E7E8] hover:border-[#4D99D3] hover:text-[#1A499A]'
                  }`}
                >
                  {pageNum}
                </button>
              </React.Fragment>
            );
          })}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="w-7 h-7 rounded-lg border border-[#E6E7E8] bg-white text-slate-600 hover:bg-[#1A499A] hover:text-white disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center transition-colors"
            title="Berikutnya"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusBadge({ status, onClick, row }) {
  const isQcPass = row.statusQC === 'QC PASS';

  if (status === 'Terkirim') {
    return (
      <div className="w-8 h-8 rounded-lg flex items-center justify-center mx-auto transition-all shadow-xs bg-[#8DC341]/20 text-[#60A945]" title="Terkirim">
         <Send size={13} />
      </div>
    );
  }

  if (status === 'Sending' || status === 'On Process') {
    return (
      <div className="w-8 h-8 rounded-lg flex items-center justify-center mx-auto transition-all shadow-xs bg-[#4D99D3]/20 text-[#1A499A]" title="Processing...">
         <i className="fas fa-circle-notch fa-spin text-xs"></i>
      </div>
    );
  }

  if (status === 'Gagal' || status === 'ERROR') {
    return (
      <button onClick={onClick} className="w-8 h-8 rounded-lg flex items-center justify-center mx-auto transition-all shadow-xs bg-[#DD101A]/15 text-[#DD101A] hover:bg-[#DD101A] hover:text-white active:scale-95" title="ERROR / Coba Lagi">
         <i className="fas fa-exclamation-triangle text-xs"></i>
      </button>
    );
  }

  // Clickable if QC PASS, otherwise disabled
  return (
    <button 
      onClick={onClick} 
      disabled={!isQcPass} 
      className={`w-8 h-8 rounded-lg flex items-center justify-center mx-auto transition-all shadow-xs ${isQcPass ? 'bg-[#4D99D3]/15 text-[#1A499A] hover:bg-[#1A499A] hover:text-white active:scale-95 cursor-pointer' : 'bg-slate-100 text-slate-300 cursor-not-allowed'}`} 
      title={isQcPass ? "Kirim Sosmed" : "Menunggu QC PASS"}
    >
       <Send size={13} />
    </button>
  );
}
