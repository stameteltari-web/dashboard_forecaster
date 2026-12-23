import React, { useEffect, useState } from 'react';
import api from '@/api/client';
import { Button, fieldClass } from '@/components/form';
import { AdminTable, SearchField } from '@/components/admin/ui';
import { formatDetails, formatWita } from '@/utils/adminFormat';

const PAGE_SIZE = 25;
const EMPTY = { q: '', group: '', from: '', to: '' };

const COLUMNS = [
  { key: 'time', header: 'Waktu', className: 'whitespace-nowrap', render: (l) => formatWita(l.createdAt) },
  {
    key: 'user',
    header: 'Pengguna',
    render: (l) => (
      <>
        <p className="font-semibold">{l.name}</p>
        {l.username && l.username !== l.name && <p className="text-[13px] text-slate-600">@{l.username}</p>}
      </>
    ),
  },
  { key: 'action', header: 'Aktivitas', render: (l) => <span title={l.action}>{l.label}</span> },
  {
    key: 'details',
    header: 'Rincian',
    className: 'min-w-[16rem] max-w-[32rem]',
    render: (l) => <p className="text-[13px] text-slate-600 break-words line-clamp-3" title={formatDetails(l.details)}>{formatDetails(l.details) || '-'}</p>,
  },
  { key: 'ip', header: 'Alamat IP', className: 'whitespace-nowrap text-[13px] text-slate-600', render: (l) => l.ip || '-' },
];

export default function AdminAuditLog() {
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, groups: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    // Jeda singkat agar pencarian tidak memanggil server di setiap ketikan.
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = Object.fromEntries(Object.entries({ ...filters, page, pageSize: PAGE_SIZE }).filter(([, v]) => v !== ''));
        const res = await api.getAuditLogs(params);
        if (!active) return;
        setData(res);
        setError('');
      } catch (err) {
        if (active) setError(err.message || 'Gagal memuat audit log');
      } finally {
        if (active) setLoading(false);
      }
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [filters, page]);

  const setFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };
  const filtered = Object.values(filters).some(Boolean);

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-xl border border-[#DD101A]/30 bg-[#DD101A]/10 px-4 py-3 text-sm text-[#DD101A]">{error}</p>
      )}
      <AdminTable
        columns={COLUMNS}
        rows={data.items}
        loading={loading}
        pageSize={PAGE_SIZE}
        server={{ total: data.total, page: data.page || 1, onPageChange: setPage }}
        emptyText={filtered ? 'Tidak ada aktivitas yang cocok.' : 'Belum ada aktivitas yang tercatat.'}
        toolbar={
          <>
            <SearchField value={filters.q} onChange={(v) => setFilter('q', v)} placeholder="Cari pengguna, aktivitas, atau rincian" className="w-full sm:w-80" />
            <select aria-label="Filter kelompok aktivitas" value={filters.group} onChange={(e) => setFilter('group', e.target.value)} className={fieldClass({ size: 'sm', className: 'sm:!w-52' })}>
              <option value="">Semua aktivitas</option>
              {data.groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <input type="date" aria-label="Dari tanggal" value={filters.from} max={filters.to || undefined} onChange={(e) => setFilter('from', e.target.value)} className={fieldClass({ size: 'sm' })} />
              <span className="text-[13px] text-slate-600">s/d</span>
              <input type="date" aria-label="Sampai tanggal" value={filters.to} min={filters.from || undefined} onChange={(e) => setFilter('to', e.target.value)} className={fieldClass({ size: 'sm' })} />
            </div>
            {filtered && <Button variant="ghost" size="sm" onClick={() => { setFilters(EMPTY); setPage(1); }}>Hapus filter</Button>}
          </>
        }
      />
    </div>
  );
}
