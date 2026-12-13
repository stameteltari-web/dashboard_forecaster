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
  Sparkles,
} from 'lucide-react';

const PRODUCT_FILTERS = [
  { id: 'Semua', label: 'Semua' },
  { id: 'harian', label: 'Harian' },
  { id: 'mingguan', label: 'Mingguan' },
  { id: 'bandara', label: 'Bandara' },
  { id: 'aerodrome', label: 'Aerodrome & WS' },
  { id: 'flight', label: 'Flight Doc' },
  { id: 'nowcasting', label: 'Nowcasting' },
];

export default function ArsipTable({
  data = [],
  loading,
  onRefresh,
  onPreview,
  onPrint,
  onNav,
  onSosmed,
  onApproveQC,
  onInfographic,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('Semua');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const countsByType = useMemo(() => {
    const map = { Semua: data.length, harian: 0, mingguan: 0, bandara: 0, aerodrome: 0, flight: 0, nowcasting: 0 };
    data.forEach((item) => {
      const t = (item.type || '').toLowerCase();
      if (Object.prototype.hasOwnProperty.call(map, t)) map[t] += 1;
    });
    return map;
  }, [data]);

  const filteredData = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return data.filter((item) => {
      const matchesSearch =
        !q ||
        (item.tglId || '').toLowerCase().includes(q) ||
        (item.forecaster || '').toLowerCase().includes(q) ||
        (item.subType || '').toLowerCase().includes(q) ||
        (item.summary || '').toLowerCase().includes(q);
      const matchesType =
        typeFilter === 'Semua' || (item.type || '').toLowerCase() === typeFilter.toLowerCase();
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
      {/* Header & Search */}
      <div className="px-4 py-3 border-b border-slate-100 flex flex-col gap-3 bg-[#182168]/[0.03]">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5">
          <h2 className="text-xs font-black text-[#182168] uppercase tracking-[0.18em] flex items-center gap-2">
            <History size={16} className="text-[#1A499A]" /> Arsip Seluruh Produk
          </h2>
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-none">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari Tgl / Nama / Sandi..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs font-bold bg-white border border-[#E6E7E8] pl-8 pr-3 py-2 rounded-xl outline-none focus:border-[#1A499A] w-full sm:w-[220px] transition-all"
              />
            </div>
            <button
              onClick={onRefresh}
              className="bg-white border border-[#E6E7E8] text-slate-500 px-3 py-1.5 rounded-xl hover:bg-slate-100 hover:text-[#1A499A] transition-all shadow-xs active:scale-95"
              title="Segarkan Data"
            >
              <i className={`fas fa-sync-alt text-xs ${loading ? 'animate-spin' : ''}`}></i>
            </button>
          </div>
        </div>

        {/* Product Quick Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          {PRODUCT_FILTERS.map((pf) => {
            const active = typeFilter === pf.id;
            return (
              <button
                key={pf.id}
                type="button"
                onClick={() => {
                  setTypeFilter(pf.id);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 border transition ${
                  active
                    ? 'bg-[#182168] text-white border-[#182168] shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-[#1A499A]/40'
                }`}
              >
                <span>{pf.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {countsByType[pf.id] ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6-Column Adaptive Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs whitespace-nowrap">
          <thead className="bg-slate-50 text-[#182168]/70 uppercase font-black text-[10px] tracking-[0.15em] border-b border-[#E6E7E8]">
            <tr>
              <th className="py-2.5 px-4">Produk</th>
              <th className="py-2.5 px-4">Tanggal</th>
              <th className="py-2.5 px-4">Ringkasan</th>
              <th className="py-2.5 px-4">Petugas</th>
              <th className="py-2.5 px-4 text-center">Status</th>
              <th className="py-2.5 px-4 text-center">Aksi Cepat</th>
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
              paginatedData.map((row, i) => {
                const isHmb = row.type === 'harian' || row.type === 'mingguan' || row.type === 'bandara';
                const canPrint = isHmb ? row.statusQC === 'QC PASS' : !!row.pdfUrl;

                return (
                  <tr key={row.id || `${row.type}-${row.tglId}-${i}`} className="group hover:bg-[#4D99D3]/5 transition-colors">
                    {/* Col 1: Produk */}
                    <td className="py-2.5 px-4">
                      <span
                        className={`text-[10px] font-black tracking-wider px-2.5 py-1 rounded-lg border uppercase inline-block ${
                          row.type === 'harian'
                            ? 'bg-[#4D99D3]/15 text-[#1A499A] border-[#4D99D3]/30'
                            : row.type === 'mingguan'
                              ? 'bg-[#182168]/10 text-[#182168] border-[#182168]/20'
                              : row.type === 'bandara'
                                ? 'bg-[#8DC341]/15 text-[#60A945] border-[#60A945]/30'
                                : row.type === 'aerodrome'
                                  ? 'bg-[#F36821]/15 text-[#F36821] border-[#F36821]/30'
                                  : row.type === 'nowcasting'
                                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                                    : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        }`}
                      >
                        {row.subType || row.type}
                      </span>
                    </td>

                    {/* Col 2: Tanggal */}
                    <td className="py-2.5 px-4 font-black text-sm text-[#182168] tracking-tight">
                      {row.tglId}
                    </td>

                    {/* Col 3: Ringkasan */}
                    <td className="py-2.5 px-4 max-w-[260px]">
                      <div className="truncate text-xs text-slate-600 font-medium" title={row.summary}>
                        {row.summary || '-'}
                      </div>
                    </td>

                    {/* Col 4: Petugas */}
                    <td className="py-2.5 px-4">
                      <div className="text-xs font-bold text-slate-700 uppercase tracking-tight">
                        {row.forecaster}
                      </div>
                      {row.verifikator && (
                        <div className="text-[10px] text-slate-400 truncate max-w-[180px]" title={`Verifikator: ${row.verifikator}`}>
                          Verif: {row.verifikator}
                        </div>
                      )}
                    </td>

                    {/* Col 5: Status */}
                    <td className="py-2.5 px-4 text-center">
                      {isHmb ? (
                        <div className="flex items-center justify-center gap-1.5">
                          {row.statusQC === 'QC PASS' ? (
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full border inline-flex items-center gap-1 bg-[#8DC341]/15 text-[#60A945] border-[#60A945]/30">
                              <CheckCircle2 size={10} /> QC PASS
                            </span>
                          ) : (
                            <button
                              onClick={() => onApproveQC(row)}
                              className="text-[10px] font-black px-2 py-0.5 rounded-full border inline-flex items-center gap-1 bg-[#FAC016]/20 text-[#7F4924] border-[#FAC016]/50 hover:bg-[#FAC016]/35 active:scale-95 transition-all"
                            >
                              <Clock size={10} className="text-[#F36821]" /> NEED QC
                            </button>
                          )}
                          <StatusBadge status={row.statusSosmed} onClick={() => onSosmed(row)} row={row} />
                        </div>
                      ) : row.type === 'aerodrome' ? (
                        <span
                          className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border inline-block ${
                            row.lifecycleStatus === 'ACTIVE'
                              ? 'bg-orange-100 text-[#F36821] border-orange-200'
                              : row.lifecycleStatus === 'CANCELLED'
                                ? 'bg-red-100 text-red-700 border-red-200'
                                : 'bg-emerald-100 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {row.lifecycleStatus}
                        </span>
                      ) : (
                        <span
                          className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border inline-block ${
                            row.pdfUrl
                              ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {row.lifecycleStatus || 'TERSIMPAN'}
                        </span>
                      )}
                    </td>

                    {/* Col 6: Aksi Cepat */}
                    <td className="py-2.5 px-4">
                      <div className="flex justify-center gap-1">
                        {(!isHmb || row.statusQC !== 'QC PASS') && (
                          <button
                            onClick={() => onNav(row)}
                            className="w-7 h-7 rounded-lg bg-white text-slate-500 hover:bg-[#F36821] hover:text-white transition-all shadow-xs border border-[#E6E7E8] flex items-center justify-center active:scale-95"
                            title="Buka di Form"
                          >
                            <Edit size={13} />
                          </button>
                        )}
                        <button
                          onClick={() => onPreview(row)}
                          className="w-7 h-7 rounded-lg bg-white text-slate-500 hover:bg-[#182168] hover:text-white transition-all shadow-xs border border-[#E6E7E8] flex items-center justify-center active:scale-95"
                          title="Preview Dokumen"
                        >
                          <Eye size={13} />
                        </button>
                        {onInfographic && (
                          <button
                            onClick={() => onInfographic(row)}
                            className={`w-7 h-7 rounded-lg transition-all shadow-xs border flex items-center justify-center active:scale-95 ${
                              row.hasInfographic
                                ? 'bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white border-indigo-200'
                                : 'bg-white text-slate-300 border-slate-100 hover:text-slate-500'
                            }`}
                            title={row.hasInfographic ? 'Lihat / Unduh Infografis EJS' : 'Belum ada slide Infografis EJS'}
                          >
                            <Sparkles size={13} />
                          </button>
                        )}
                        <button
                          onClick={() => onPrint(row)}
                          disabled={!canPrint}
                          className={`w-7 h-7 rounded-lg transition-all shadow-xs border flex items-center justify-center active:scale-95 ${
                            canPrint
                              ? 'bg-white text-slate-500 hover:bg-[#60A945] hover:text-white border-[#E6E7E8]'
                              : 'bg-slate-50 text-slate-300 border-slate-100 cursor-not-allowed opacity-50'
                          }`}
                          title="Unduh PDF"
                        >
                          <Download size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-2.5 bg-slate-50/80 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-500 font-semibold">
          <span>Tampilkan</span>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="bg-white border border-[#E6E7E8] rounded-lg px-2 py-1 text-xs font-black text-[#182168] outline-none focus:border-[#1A499A] cursor-pointer"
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
      <div className="w-7 h-7 rounded-lg flex items-center justify-center transition-all shadow-xs bg-[#8DC341]/20 text-[#60A945]" title="Terkirim">
        <Send size={12} />
      </div>
    );
  }

  if (status === 'Sending' || status === 'On Process') {
    return (
      <div className="w-7 h-7 rounded-lg flex items-center justify-center transition-all shadow-xs bg-[#4D99D3]/20 text-[#1A499A]" title="Processing...">
        <i className="fas fa-circle-notch fa-spin text-xs"></i>
      </div>
    );
  }

  // Tidak ada balasan n8n dalam 90 detik (atau pengiriman terputus): cek sosmed, kirim ulang, atau hubungi admin.
  if (status === 'Belum Dikonfirmasi') {
    return (
      <button
        onClick={onClick}
        className="w-7 h-7 rounded-lg flex items-center justify-center transition-all shadow-xs bg-[#F36821]/15 text-[#F36821] hover:bg-[#F36821] hover:text-white active:scale-95"
        title="Belum ada konfirmasi dari n8n. Cek akun sosmed, kirim ulang, atau hubungi admin."
      >
        <i className="fas fa-question-circle text-xs"></i>
      </button>
    );
  }

  if (status === 'Gagal' || status === 'ERROR') {
    return (
      <button onClick={onClick} className="w-7 h-7 rounded-lg flex items-center justify-center transition-all shadow-xs bg-[#DD101A]/15 text-[#DD101A] hover:bg-[#DD101A] hover:text-white active:scale-95" title="ERROR / Coba Lagi">
        <i className="fas fa-exclamation-triangle text-xs"></i>
      </button>
    );
  }

  return (
    <button
      onClick={onClick}
      disabled={!isQcPass}
      className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all shadow-xs ${isQcPass ? 'bg-[#4D99D3]/15 text-[#1A499A] hover:bg-[#1A499A] hover:text-white active:scale-95 cursor-pointer' : 'bg-slate-100 text-slate-300 cursor-not-allowed'}`}
      title={isQcPass ? 'Kirim Sosmed' : 'Menunggu QC PASS'}
    >
      <Send size={12} />
    </button>
  );
}
