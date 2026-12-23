const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const WITA = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Makassar', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** "23 Des 2026, 14.05 WITA" */
export function formatWita(value) {
  return value ? `${WITA.format(new Date(value))} WITA` : '';
}

export const monthLabel = (month, year) => `${MONTHS[month - 1]} ${year}`;

/** "5 menit lalu"; lebih dari sehari memakai tanggal lengkap. */
export function timeAgo(value, now) {
  const min = Math.max(0, Math.floor((now - new Date(value).getTime()) / 60000));
  if (min < 1) return 'baru saja';
  if (min < 60) return `${min} menit lalu`;
  if (min < 1440) return `${Math.floor(min / 60)} jam lalu`;
  return formatWita(value);
}

const DETAIL_LABELS = {
  id: 'ID', username: 'akun', name: 'nama', type: 'produk', tglId: 'tanggal', tgl_id: 'tanggal', roles: 'hak akses',
  status: 'status', label: 'label', content: 'isi', category: 'kategori', product_id: 'produk', word: 'kata',
  format_type: 'format', shift: 'shift', task: 'tugas', filename: 'berkas', month: 'bulan', year: 'tahun',
  is_active: 'aktif', password_changed: 'password diganti',
};

function detailValue(v) {
  if (typeof v === 'boolean') return v ? 'ya' : 'tidak';
  return typeof v === 'object' ? (Array.isArray(v) && v.every((x) => typeof x !== 'object') ? v.join(', ') : JSON.stringify(v)) : String(v);
}

/** Rincian audit log menjadi satu baris teks. `role` dilewati karena sudah termuat di `roles`. */
export function formatDetails(details) {
  return Object.entries(details || {})
    .filter(([k, v]) => v !== null && v !== undefined && v !== '' && !(k === 'role' && details.roles))
    .map(([k, v]) => `${DETAIL_LABELS[k] || k}: ${detailValue(v)}`)
    .join(' · ');
}
