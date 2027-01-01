import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  History,
  Search,
  CheckCircle2,
  Clock,
  Send,
  Eye,
  Download,
  Pencil,
  Lock,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  RefreshCw,
  SlidersHorizontal,
  FileSpreadsheet,
  MoreHorizontal,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  X,
  Copy,
  Loader2,
} from 'lucide-react';
import api from '@/api/client';
import ArchiveFilterPanel, { EMPTY_ARCHIVE_FILTERS } from './ArchiveFilterPanel';
import ArchiveHistoryDrawer from './ArchiveHistoryDrawer';
import {
  PRODUCT_FILTERS,
  PRODUCT_BADGE,
  PersonCell,
  formatProductDate,
  qcBadgeClass,
  docBadgeClass,
} from './archiveUi';

const HMB = ['harian', 'mingguan', 'bandara'];
// Status QC bisa diubah ke QC PASS dari arsip.
const QC_TYPES = [...HMB, 'siaran-pers'];
const FILTER_LABELS = {
  from: 'Dari',
  to: 'Sampai',
  createdBy: 'Dibuat oleh',
  editedBy: 'Diedit oleh',
  forecaster: 'Forecaster',
  qc: 'QC',
  doc: 'Dokumen',
};

function useDebounced(value, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

function IconAction({ icon, label, onClick, disabled, tone = 'navy', active = false }) {
  const tones = {
    navy: 'hover:bg-[#182168] hover:text-white hover:border-[#182168]',
    orange: 'hover:bg-[#F36821] hover:text-white hover:border-[#F36821]',
    green: 'hover:bg-[#60A945] hover:text-white hover:border-[#60A945]',
    blue: 'hover:bg-[#1A499A] hover:text-white hover:border-[#1A499A]',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg border shadow-xs transition active:scale-95 ${
        disabled
          ? 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300'
          : `border-[#E6E7E8] bg-white text-slate-500 ${active ? 'border-[#1A499A] text-[#1A499A]' : ''} ${tones[tone]}`
      }`}
    >
      {React.createElement(icon, { size: 13 })}
    </button>
  );
}

function SortHeader({ label, field, sort, onSort }) {
  const active = sort.startsWith(field);
  const desc = sort.endsWith('desc');
  const Icon = !active ? ArrowUpDown : desc ? ArrowDown : ArrowUp;
  return (
    <button
      type="button"
      onClick={() => onSort(active && desc ? `${field}_asc` : `${field}_desc`)}
      className={`inline-flex items-center gap-1 uppercase tracking-[0.15em] transition hover:text-[#1A499A] ${active ? 'text-[#1A499A]' : ''}`}
      title={`Urutkan ${label.toLowerCase()}`}
    >
      {label} <Icon size={11} />
    </button>
  );
}

/**
 * Status sosmed: teks status dan tombol aksi digabung dalam satu pill.
 * Aturan aksi sama dengan versi sebelumnya: kirim hanya bila QC PASS,
 * kirim ulang bila ERROR / Belum Dikonfirmasi, tidak bisa diklik saat diproses atau Terkirim.
 */
function SosmedPill({ row, onClick, pill }) {
  const status = row.docStatus || row.statusSosmed || 'Belum Terkirim';
  const raw = row.statusSosmed;
  const isQcPass = row.statusQC === 'QC PASS';
  const tone = docBadgeClass(status);
  const text = <span className="min-w-0 truncate">{status}</span>;
  const cls = `${pill} ${tone} max-w-[150px]`;

  if (raw === 'Terkirim') {
    return <span className={cls} title="Terkirim ke sosmed"><CheckCircle2 size={10} className="shrink-0" />{text}</span>;
  }
  if ((raw === 'Sending' || raw === 'On Process') && status !== 'Belum Dikonfirmasi') {
    return <span className={cls} title="Sedang diproses..."><Loader2 size={10} className="shrink-0 animate-spin" />{text}</span>;
  }
  if (status === 'Belum Dikonfirmasi') {
    return (
      <button type="button" onClick={onClick} className={`${cls} hover:brightness-95 active:scale-95`}
        title="Belum ada konfirmasi dari n8n. Cek akun sosmed, kirim ulang, atau hubungi admin. Klik untuk kirim ulang.">
        <i className="fas fa-question-circle shrink-0 text-[9px]" />{text}
      </button>
    );
  }
  if (raw === 'Gagal' || raw === 'ERROR') {
    return (
      <button type="button" onClick={onClick} className={`${cls} hover:brightness-95 active:scale-95`} title="Gagal terkirim. Klik untuk coba lagi.">
        <i className="fas fa-exclamation-triangle shrink-0 text-[9px]" />{text}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!isQcPass}
      className={`${cls} ${isQcPass ? 'hover:brightness-95 active:scale-95' : 'cursor-not-allowed opacity-60'}`}
      title={isQcPass ? 'Klik untuk kirim ke sosmed' : 'Menunggu QC PASS'}
    >
      <Send size={10} className="shrink-0" />{text}
    </button>
  );
}

function StatusCell({ row, onApproveQC, onSosmed }) {
  const isHmb = HMB.includes(row.type);
  const canPublish = isHmb || row.canPublish; // termasuk Lewotobi Cuaca Buruk (PD)
  const pill = 'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap';
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <span className="w-10 shrink-0 text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">QC</span>
        {row.statusQC == null ? (
          <span className="text-[10.5px] italic text-slate-400" title="Produk ini tidak melalui QC">Tidak berlaku</span>
        ) : QC_TYPES.includes(row.type) && row.statusQC !== 'QC PASS' ? (
          <button type="button" onClick={() => onApproveQC(row)} className={`${pill} ${qcBadgeClass(row.statusQC)} hover:brightness-95 active:scale-95`}
            title="Klik untuk QC PASS">
            <Clock size={10} className="text-[#F36821]" /> {row.statusQC}
          </button>
        ) : (
          <span className={`${pill} ${qcBadgeClass(row.statusQC)}`}>
            {row.statusQC === 'QC PASS' && <CheckCircle2 size={10} />} {row.statusQC}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        <span className="w-10 shrink-0 text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">
          {canPublish || row.type === 'nowcasting' ? 'Sosmed' : 'Dok'}
        </span>
        {canPublish ? (
          <SosmedPill row={row} pill={pill} onClick={() => onSosmed(row)} />
        ) : (
          <span className={`${pill} ${docBadgeClass(row.docStatus)} min-w-0 max-w-[150px] truncate`} title={row.docStatus}>{row.docStatus}</span>
        )}
      </div>
    </div>
  );
}

/** Menu "Lainnya" — dirender di portal agar tidak terpotong oleh tabel yang bisa di-scroll. */
function MoreMenu({ anchor, items, onClose }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);

  useEffect(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const width = 220;
    const left = Math.min(window.innerWidth - width - 8, Math.max(8, r.right - width));
    const estHeight = items.length * 34 + 12;
    const top = r.bottom + estHeight > window.innerHeight - 8 ? r.top - estHeight - 4 : r.bottom + 4;
    setPos({ top, left, width });
  }, [anchor, items.length]);

  useEffect(() => {
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target) && !anchor?.contains(e.target)) onClose();
    };
    const onKey = (e) => e.key === 'Escape' && onClose();
    const onScroll = () => onClose();
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [anchor, onClose]);

  if (!pos) return null;
  return createPortal(
    <div
      ref={ref}
      role="menu"
      className="fixed z-[10000] rounded-xl border border-[#E6E7E8] bg-white p-1 shadow-lg"
      style={{ top: pos.top, left: pos.left, width: pos.width }}
    >
      {items.map((it) => (
        <button
          key={it.label}
          type="button"
          role="menuitem"
          disabled={it.disabled}
          title={it.hint || it.label}
          onClick={() => {
            onClose();
            it.onClick();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-slate-600 hover:bg-[#1A499A]/5 hover:text-[#182168] disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
        >
          <it.icon size={13} className="shrink-0" /> {it.label}
        </button>
      ))}
    </div>,
    document.body
  );
}

export default function ArsipTable({
  data,
  onRefresh,
  onPreview,
  onPrint,
  onNav,
  onSosmed,
  onApproveQC,
  onInfographic,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounced(searchTerm.trim());
  const [filters, setFilters] = useState(EMPTY_ARCHIVE_FILTERS);
  const [sort, setSort] = useState('tgl_desc');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [showFilter, setShowFilter] = useState(false);
  const [historyRow, setHistoryRow] = useState(null);
  const [menu, setMenu] = useState(null); // { row, anchor }
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState({ items: [], total: 0, counts: {}, users: [], forecasters: [], historyEnabled: true });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  const params = useMemo(() => ({
    q: debouncedSearch,
    type: filters.type === 'Semua' ? '' : filters.type,
    from: filters.from,
    to: filters.to,
    createdBy: filters.createdBy,
    editedBy: filters.editedBy,
    forecaster: filters.forecaster,
    qc: filters.qc,
    doc: filters.doc,
    sort,
  }), [debouncedSearch, filters, sort]);

  // Halaman kembali ke 1 setiap filter/pencarian/urutan berubah.
  useEffect(() => setCurrentPage(1), [params, pageSize]);

  // `data` dari Dashboard berubah setelah aksi induk (QC PASS, kirim sosmed, refresh) → ambil ulang arsip.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.getArchive({ ...params, page: currentPage, pageSize })
      .then((res) => {
        if (!alive) return;
        setResult(res);
        setError('');
      })
      .catch((err) => {
        if (!alive) return;
        if (err.isUnauthorized) return;
        setError(err.message || 'Gagal memuat arsip');
      })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [params, currentPage, pageSize, data, tick]);

  const handleRefresh = () => {
    setTick((t) => t + 1);
    onRefresh?.();
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const { blob, fileName } = await api.exportArchiveCsv(params);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err.message || 'Gagal mengekspor arsip');
    } finally {
      setExporting(false);
    }
  };

  // Unduh: aturan sama dengan sebelumnya. PDF Aerodrome/Flight lewat tautan GET → catat ke riwayat dari client.
  const handleDownload = (row) => {
    onPrint(row);
    if (['aerodrome', 'flight', 'lewotobi'].includes(row.type) && row.pdfUrl) {
      api.logArchiveActivity(row.type, row.recordKey, { activity: 'download', format: 'pdf' })
        .catch(() => {});
    }
  };

  const copyInfo = async (row) => {
    const d = formatProductDate(row.tglId);
    const text = `${row.typeLabel} — ${row.subType} — ${d.label}\n${row.summaryFull || row.summary || ''}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(row.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setError('Gagal menyalin ke clipboard');
    }
  };

  const activeFilterChips = Object.entries(filters)
    .filter(([k, v]) => k !== 'type' && v)
    .map(([k, v]) => {
      let label = v;
      if (k === 'createdBy' || k === 'editedBy') label = result.users.find((u) => String(u.id) === v)?.name || v;
      if (k === 'from' || k === 'to') label = formatProductDate(v).label;
      return { key: k, text: `${FILTER_LABELS[k]}: ${label}` };
    });

  const { items, total, counts } = result;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;

  const visiblePages = useMemo(() => {
    if (totalPages <= 5) return Array.from({ length: totalPages }, (_, i) => i + 1);
    if (safePage <= 3) return [1, 2, 3, 4, totalPages];
    if (safePage >= totalPages - 2) return [1, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    return [1, safePage - 1, safePage, safePage + 1, totalPages];
  }, [safePage, totalPages]);

  const closeMenu = useCallback(() => setMenu(null), []);

  const menuItems = (row) => {
    const isHmb = HMB.includes(row.type);
    const list = [];
    // Lewotobi mode Normal tidak punya infografis (hanya Peringatan Dini).
    if (onInfographic && (row.hasInfographic || row.type !== 'lewotobi')) {
      list.push({
        label: row.hasInfographic ? 'Lihat / Unduh Infografis' : 'Infografis (belum ada slide)',
        icon: Sparkles,
        onClick: () => onInfographic(row),
      });
    }
    if (QC_TYPES.includes(row.type) && row.statusQC !== 'QC PASS') {
      list.push({ label: 'Tandai QC PASS', icon: CheckCircle2, onClick: () => onApproveQC(row) });
    }
    if (isHmb || row.canPublish) {
      const canSend = row.statusQC === 'QC PASS' && !['Terkirim', 'Sending', 'On Process'].includes(row.statusSosmed);
      list.push({
        label: row.statusSosmed === 'ERROR' || row.statusSosmed === 'Belum Dikonfirmasi' ? 'Kirim Ulang ke Sosmed' : 'Kirim ke Sosmed',
        icon: Send,
        disabled: !canSend,
        hint: row.statusQC !== 'QC PASS' ? 'Menunggu QC PASS' : undefined,
        onClick: () => onSosmed(row),
      });
    }
    list.push({ label: copiedId === row.id ? 'Tersalin' : 'Salin info dokumen', icon: Copy, onClick: () => copyInfo(row) });
    return list;
  };

  return (
    <div className="relative bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-100 flex flex-col gap-3 bg-[#182168]/[0.03]">
        <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-2.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-xs font-black text-[#182168] uppercase tracking-[0.18em] flex items-center gap-2">
              <History size={16} className="text-[#1A499A]" /> Arsip Seluruh Produk
              <span className="rounded-full bg-[#182168] px-2 py-0.5 text-[10px] font-black tracking-normal text-white">
                {counts.Semua ?? 0}
              </span>
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Telusuri dokumen produksi beserta pembuat, pengedit terakhir, dan riwayat perubahannya.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 w-full xl:w-auto xl:flex-nowrap xl:shrink-0">
            <div className="relative basis-full sm:basis-auto sm:flex-1 xl:flex-none">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                placeholder="Cari produk, tanggal, ringkasan, petugas..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Cari arsip"
                className="text-xs font-semibold bg-white border border-[#E6E7E8] pl-8 pr-3 py-2 rounded-xl outline-none focus:border-[#1A499A] focus:ring-2 focus:ring-[#1A499A]/15 w-full xl:w-[220px] transition-all"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilter((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                showFilter || activeFilterChips.length
                  ? 'border-[#1A499A] bg-[#1A499A]/5 text-[#1A499A]'
                  : 'border-[#E6E7E8] bg-white text-slate-600 hover:text-[#1A499A]'
              }`}
              title="Filter lanjutan"
              aria-expanded={showFilter}
            >
              <SlidersHorizontal size={13} /> Filter
              {activeFilterChips.length > 0 && (
                <span className="rounded-full bg-[#1A499A] px-1.5 text-[10px] text-white">{activeFilterChips.length}</span>
              )}
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting || total === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E6E7E8] bg-white px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:text-[#60A945] disabled:opacity-50 active:scale-95"
              title="Ekspor hasil filter ke CSV (dapat dibuka di Excel)"
            >
              {exporting ? <Loader2 size={13} className="animate-spin" /> : <FileSpreadsheet size={13} />} Ekspor
            </button>
            <button
              type="button"
              onClick={handleRefresh}
              className="bg-white border border-[#E6E7E8] text-slate-500 px-3 py-1.5 rounded-xl hover:bg-slate-100 hover:text-[#1A499A] transition-all shadow-xs active:scale-95"
              title="Segarkan Data"
              aria-label="Segarkan data"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* Chip kategori (angka = jumlah aktual dari server, mengikuti filter lain) */}
        <div className="flex flex-wrap gap-1.5">
          {PRODUCT_FILTERS.map((pf) => {
            const active = filters.type === pf.id;
            return (
              <button
                key={pf.id}
                type="button"
                onClick={() => setFilters((f) => ({ ...f, type: pf.id }))}
                className={`px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 border transition ${
                  active
                    ? 'bg-[#182168] text-white border-[#182168] shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-[#1A499A]/40'
                }`}
              >
                <span>{pf.label}</span>
                <span className={`px-1.5 rounded-full text-[10px] font-black ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  {counts[pf.id] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        {activeFilterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeFilterChips.map((c) => (
              <span key={c.key} className="inline-flex items-center gap-1 rounded-full border border-[#4D99D3]/30 bg-[#4D99D3]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1A499A]">
                {c.text}
                <button
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, [c.key]: '' }))}
                  className="rounded-full p-px hover:bg-[#1A499A]/15"
                  aria-label={`Hapus filter ${c.text}`}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => setFilters((f) => ({ ...EMPTY_ARCHIVE_FILTERS, type: f.type }))}
              className="text-[11px] font-semibold text-slate-500 underline-offset-2 hover:text-[#DD101A] hover:underline"
            >
              Hapus semua
            </button>
          </div>
        )}

        {showFilter && (
          <ArchiveFilterPanel
            value={filters}
            users={result.users}
            forecasters={result.forecasters}
            onApply={(next) => {
              setFilters(next);
              setShowFilter(false);
            }}
            onReset={() => {
              setFilters(EMPTY_ARCHIVE_FILTERS);
              setShowFilter(false);
            }}
            onClose={() => setShowFilter(false)}
          />
        )}

        {result.historyEnabled === false && (
          <p className="rounded-lg border border-[#FAC016]/50 bg-[#FAC016]/10 px-3 py-1.5 text-[11px] text-[#7F4924]">
            Pencatatan riwayat belum aktif (migration 032 belum dijalankan). Kolom pembuat memakai nama forecaster.
          </p>
        )}
        {error && (
          <p className="rounded-lg border border-[#DD101A]/25 bg-[#DD101A]/5 px-3 py-1.5 text-[11px] font-semibold text-[#DD101A]">{error}</p>
        )}
      </div>

      {/* Tabel (scroll horizontal pada layar sempit) */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1088px] table-fixed text-left text-xs">
          <colgroup>
            <col className="w-[112px]" />
            <col className="w-[96px]" />
            <col className="w-[280px]" />
            <col className="w-[142px]" />
            <col className="w-[142px]" />
            <col className="w-[164px]" />
            <col className="w-[152px]" />
          </colgroup>
          <thead className="bg-slate-50 text-[#182168]/70 uppercase font-black text-[10px] tracking-[0.15em] border-b border-[#E6E7E8]">
            <tr>
              <th className="py-2.5 px-2.5">Produk</th>
              <th className="py-2.5 px-2.5"><SortHeader label="Tanggal" field="tgl" sort={sort} onSort={setSort} /></th>
              <th className="py-2.5 px-2.5">Ringkasan</th>
              <th className="py-2.5 px-2.5">Dibuat Oleh</th>
              <th className="py-2.5 px-2.5"><SortHeader label="Terakhir Diedit" field="edited" sort={sort} onSort={setSort} /></th>
              <th className="py-2.5 px-2.5">Status</th>
              <th className="py-2.5 px-2.5 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className={`divide-y divide-slate-100 transition-opacity ${loading && items.length ? 'opacity-60' : ''}`}>
            {items.length === 0 ? (
              <tr>
                <td colSpan="7" className="py-10 text-center text-xs font-bold text-slate-400 uppercase tracking-widest italic">
                  {loading ? 'Memuat data...' : debouncedSearch || activeFilterChips.length || filters.type !== 'Semua'
                    ? 'Tidak ada arsip yang cocok dengan pencarian/filter.'
                    : 'Belum ada data produksi.'}
                </td>
              </tr>
            ) : (
              items.map((row) => {
                const isHmb = HMB.includes(row.type);
                const canPrint = isHmb ? row.statusQC === 'QC PASS' : !!row.pdfUrl;
                const downloadLabel = row.type === 'bandara' ? 'Unduh infografis (ZIP)' : 'Unduh PDF';
                const canEdit = !isHmb || row.statusQC !== 'QC PASS';
                const date = formatProductDate(row.tglId);

                return (
                  <tr key={row.id} className="group align-top hover:bg-[#4D99D3]/5 transition-colors">
                    {/* Produk */}
                    <td className="py-2.5 px-2.5">
                      <span
                        className={`inline-block max-w-full rounded-lg border px-2 py-1 text-[10px] font-black uppercase leading-tight tracking-wide break-words ${PRODUCT_BADGE[row.type] || PRODUCT_BADGE.flight}`}
                        title={row.typeLabel}
                      >
                        {row.subType || row.type}
                      </span>
                    </td>

                    {/* Tanggal */}
                    <td className="py-2.5 px-2.5">
                      <div className="font-black text-[13px] text-[#182168] tracking-tight whitespace-nowrap">{date.label}</div>
                      <div className="text-[10.5px] text-slate-400">{date.weekday}</div>
                    </td>

                    {/* Ringkasan */}
                    <td className="py-2.5 px-2.5">
                      <div
                        className="line-clamp-2 text-[11.5px] font-medium leading-snug text-slate-600 whitespace-pre-line"
                        title={row.summaryFull || row.summary}
                      >
                        {row.summary || '-'}
                      </div>
                      <div className="mt-0.5 truncate text-[10.5px] text-slate-400" title={`Forecaster on duty: ${row.forecaster}${row.verifikator ? ` · Verifikator: ${row.verifikator}` : ''}`}>
                        On duty: <span className="font-semibold uppercase text-slate-500">{row.forecaster}</span>
                        {row.verifikator && <> · Verif: {row.verifikator}</>}
                      </div>
                    </td>

                    {/* Dibuat Oleh */}
                    <td className="py-2.5 px-2.5">
                      <PersonCell
                        name={row.createdBy?.name}
                        at={row.createdBy?.at}
                        muted={row.createdBy?.legacy}
                        note={row.createdBy?.legacy ? 'data lama' : undefined}
                      />
                    </td>

                    {/* Terakhir Diedit */}
                    <td className="py-2.5 px-2.5">
                      {row.lastEdited ? (
                        <PersonCell name={row.lastEdited.name} at={row.lastEdited.at} />
                      ) : (
                        <PersonCell empty="Belum pernah diedit" />
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-2.5 px-2.5">
                      <StatusCell row={row} onApproveQC={onApproveQC} onSosmed={onSosmed} />
                    </td>

                    {/* Aksi */}
                    <td className="py-2.5 px-2.5">
                      <div className="flex justify-center gap-[3px]">
                        <IconAction icon={Eye} label="Preview dokumen" onClick={() => onPreview(row)} />
                        {canEdit ? (
                          <IconAction icon={Pencil} label="Buka di form (edit)" tone="orange" onClick={() => onNav(row)} />
                        ) : (
                          <IconAction icon={Lock} label="Terkunci: sudah QC PASS" disabled />
                        )}
                        <IconAction icon={History} label="Riwayat & versi" tone="blue" onClick={() => setHistoryRow(row)} />
                        <IconAction
                          icon={Download}
                          label={canPrint ? downloadLabel : isHmb ? `${downloadLabel} — menunggu QC PASS` : 'PDF belum tersedia'}
                          tone="green"
                          disabled={!canPrint}
                          onClick={() => handleDownload(row)}
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            const anchor = e.currentTarget;
                            setMenu((m) => (m?.row.id === row.id ? null : { row, anchor }));
                          }}
                          title="Aksi lainnya"
                          aria-label="Aksi lainnya"
                          aria-haspopup="menu"
                          aria-expanded={menu?.row.id === row.id}
                          className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-lg border shadow-xs transition active:scale-95 ${
                            menu?.row.id === row.id
                              ? 'border-[#182168] bg-[#182168] text-white'
                              : 'border-[#E6E7E8] bg-white text-slate-500 hover:bg-slate-100'
                          }`}
                        >
                          <MoreHorizontal size={13} />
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

      {/* Pagination */}
      <div className="px-4 py-2.5 bg-slate-50/80 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-500 font-semibold">
          <span>Tampilkan</span>
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="bg-white border border-[#E6E7E8] rounded-lg px-2 py-1 text-xs font-black text-[#182168] outline-none focus:border-[#1A499A] cursor-pointer"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
          <span>
            • {total === 0 ? '0' : `${startIdx + 1}–${Math.min(startIdx + pageSize, total)}`} dari{' '}
            <strong className="text-[#182168]">{total}</strong> data
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setCurrentPage(Math.max(1, safePage - 1))}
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
            onClick={() => setCurrentPage(Math.min(totalPages, safePage + 1))}
            className="w-7 h-7 rounded-lg border border-[#E6E7E8] bg-white text-slate-600 hover:bg-[#1A499A] hover:text-white disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center transition-colors"
            title="Berikutnya"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {menu && <MoreMenu anchor={menu.anchor} items={menuItems(menu.row)} onClose={closeMenu} />}
      {historyRow && <ArchiveHistoryDrawer row={historyRow} onClose={() => setHistoryRow(null)} />}
    </div>
  );
}
