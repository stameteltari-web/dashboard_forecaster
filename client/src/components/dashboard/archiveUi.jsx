import React from 'react';

// Konstanta & komponen kecil bersama untuk Arsip Seluruh Produk (ArsipTable, filter, drawer riwayat).

export const PRODUCT_FILTERS = [
  { id: 'Semua', label: 'Semua' },
  { id: 'harian', label: 'Harian' },
  { id: 'mingguan', label: 'Mingguan' },
  { id: 'bandara', label: 'Bandara' },
  { id: 'aerodrome', label: 'Aerodrome & WS' },
  { id: 'lewotobi', label: 'Lewotobi' },
  { id: 'siaran-pers', label: 'Siaran Pers' },
  { id: 'flight', label: 'Flight Doc' },
  { id: 'nowcasting', label: 'Nowcasting' },
];

export const QC_OPTIONS = ['NEED QC', 'QC PASS', 'REJECTED', 'REVISION'];

// Status dokumen per jenis produk (tidak sama dengan status QC).
export const DOC_STATUS_GROUPS = [
  { label: 'Sosmed (Harian, Mingguan, Bandara, Lewotobi PD, Siaran Pers, Nowcasting)', options: ['Belum Terkirim', 'Sending', 'Terkirim', 'ERROR', 'Belum Dikonfirmasi'] },
  { label: 'Aerodrome & WS Warning', options: ['ACTIVE', 'CANCELLED', 'ENDED'] },
  { label: 'Flight Document & Lewotobi Normal', options: ['PDF SIAP', 'TERSIMPAN'] },
];

export const PRODUCT_BADGE = {
  harian: 'bg-[#4D99D3]/15 text-[#1A499A] border-[#4D99D3]/30',
  mingguan: 'bg-[#182168]/10 text-[#182168] border-[#182168]/20',
  bandara: 'bg-[#8DC341]/15 text-[#4f8a37] border-[#60A945]/30',
  aerodrome: 'bg-[#F36821]/12 text-[#c4541a] border-[#F36821]/30',
  nowcasting: 'bg-amber-100 text-amber-800 border-amber-300',
  flight: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  lewotobi: 'bg-[#7F4924]/10 text-[#7F4924] border-[#7F4924]/25',
  'siaran-pers': 'bg-sky-50 text-sky-700 border-sky-200',
};

const QC_BADGE = {
  'QC PASS': 'bg-[#8DC341]/15 text-[#4f8a37] border-[#60A945]/30',
  'NEED QC': 'bg-[#FAC016]/20 text-[#7F4924] border-[#FAC016]/50',
  REJECTED: 'bg-[#DD101A]/10 text-[#DD101A] border-[#DD101A]/25',
  REVISION: 'bg-[#F36821]/12 text-[#c4541a] border-[#F36821]/30',
};

const DOC_BADGE = {
  Terkirim: 'bg-[#8DC341]/15 text-[#4f8a37] border-[#60A945]/30',
  Sending: 'bg-[#4D99D3]/15 text-[#1A499A] border-[#4D99D3]/30',
  'On Process': 'bg-[#4D99D3]/15 text-[#1A499A] border-[#4D99D3]/30',
  'Ready for QC': 'bg-[#4D99D3]/15 text-[#1A499A] border-[#4D99D3]/30',
  ERROR: 'bg-[#DD101A]/10 text-[#DD101A] border-[#DD101A]/25',
  Gagal: 'bg-[#DD101A]/10 text-[#DD101A] border-[#DD101A]/25',
  'Belum Dikonfirmasi': 'bg-[#F36821]/12 text-[#c4541a] border-[#F36821]/30',
  ACTIVE: 'bg-orange-100 text-[#c4541a] border-orange-200',
  CANCELLED: 'bg-red-50 text-red-700 border-red-200',
  ENDED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'PDF SIAP': 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export const qcBadgeClass = (status) => QC_BADGE[status] || 'bg-slate-100 text-slate-600 border-slate-200';
export const docBadgeClass = (status) => DOC_BADGE[status] || 'bg-slate-100 text-slate-600 border-slate-200';

const AVATAR_COLORS = ['#182168', '#1A499A', '#4D99D3', '#60A945', '#F36821', '#7F4924', '#0f766e', '#6d28d9'];

export function initialsOf(name = '') {
  const parts = String(name)
    .replace(/[,.].*$/, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function Avatar({ name, muted = false, size = 28 }) {
  let hash = 0;
  for (const ch of String(name || '')) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const color = AVATAR_COLORS[hash % AVATAR_COLORS.length];
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-display font-semibold text-white"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.38),
        backgroundColor: muted ? '#CBD5E1' : color,
      }}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  );
}

const DT_FMT = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Makassar',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const D_FMT = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const WEEKDAY_FMT = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', weekday: 'long' });

/** "15 Des 2026, 14.30 WITA" */
export function formatDateTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${DT_FMT.format(d)} WITA`;
}

/** Tanggal produk (YYYY-MM-DD) → { label: "15 Des 2026", weekday: "Selasa" } */
export function formatProductDate(tglId) {
  if (!tglId || !/^\d{4}-\d{2}-\d{2}$/.test(tglId)) return { label: tglId || '-', weekday: '' };
  const d = new Date(`${tglId}T00:00:00Z`);
  return { label: D_FMT.format(d), weekday: WEEKDAY_FMT.format(d) };
}

/** Pembuat + waktu (dua baris). */
export function PersonCell({ name, at, note, empty, muted = false }) {
  if (empty) {
    return <span className="text-[11px] italic text-slate-400">{empty}</span>;
  }
  return (
    <div className="flex items-center gap-2 min-w-0">
      <Avatar name={name} muted={muted} />
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold text-slate-700" title={name}>
          {name || '-'}
        </div>
        <div className="truncate text-[10.5px] text-slate-400" title={note ? `${formatDateTime(at)} · ${note}` : formatDateTime(at)}>
          {formatDateTime(at) || '—'}
          {note && <span className="ml-1 rounded bg-slate-100 px-1 py-px text-[9.5px] font-semibold text-slate-500">{note}</span>}
        </div>
      </div>
    </div>
  );
}
