import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../../components/Modals';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { AdminPageActions, AdminTable, RowActions, SearchField } from '@/components/admin/ui';
import { Badge, Button, fieldClass } from '@/components/form';

// Sama dengan STATUS_QC & STATUS_SOSMED di server/utils/security.js.
const QC_OPTIONS = ['NEED QC', 'QC PASS', 'REVISION', 'REJECTED'];
const SOSMED_OPTIONS = ['Belum Terkirim', 'On Process', 'Ready for QC', 'Sending', 'Belum Dikonfirmasi', 'Terkirim', 'ERROR'];

// Endpoint status memakai tanggal, jadi hanya untuk produk dengan satu record per tanggal.
const STATUS_EDITABLE = new Set(['harian', 'mingguan', 'bandara']);

// Status di luar daftar tetap ditampilkan apa adanya, bukan jatuh ke opsi pertama.
const withCurrent = (options, value) => (!value || options.includes(value) ? options : [value, ...options]);

const TYPE_LABELS = {
  harian: 'Harian',
  mingguan: 'Mingguan',
  bandara: 'Bandara',
  aerodrome: 'Aerodrome',
  flight: 'Flight Document',
  lewotobi: 'Lewotobi',
  nowcasting: 'Nowcasting',
};
const typeLabel = (type) => TYPE_LABELS[type] || type;
const labelOf = (row) => row.subType || typeLabel(row.type);
const rowKeyOf = (row) => `${row.type}-${row.recordId ?? row.tglId}`;

export default function AdminHistory() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, row: null });
  const { showToast } = useToast();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'superadmin' || (Array.isArray(user?.roles) && user.roles.includes('superadmin'));

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.getDashboardData();
      setData(res);
    } catch (e) {
      console.error(e);
      showToast('Gagal memuat riwayat produk', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDeleteRequest = (row) => {
    setConfirmModal({ isOpen: true, row });
  };

  const handleUpdateQC = async (row, newStatus) => {
    try {
      await api.updateQCStatus(row.tglId, newStatus, row.type);
      showToast(`Status QC ${row.tglId} diperbarui`, 'success');
      await loadData();
    } catch (e) {
      showToast('Gagal mengubah status QC: ' + e.message, 'error');
    }
  };

  const handleUpdateSosmed = async (row, newStatus) => {
    try {
      await api.updateSosmedStatus(row.tglId, newStatus, row.type);
      showToast(`Status sosmed ${row.tglId} diperbarui`, 'success');
      await loadData();
    } catch (e) {
      showToast('Gagal mengubah status sosmed: ' + e.message, 'error');
    }
  };

  const executeDelete = async () => {
    const row = confirmModal.row;
    setConfirmModal({ isOpen: false, row: null });
    setLoading(true);
    try {
      // recordId = tanggal untuk Harian/Mingguan/Bandara, id record untuk lainnya.
      await api.deleteHistory(row.recordId ?? row.tglId, row.type);
      showToast(`${labelOf(row)} ${row.tglId} berhasil dihapus`, 'success');
      await loadData();
    } catch (e) {
      showToast('Gagal menghapus riwayat: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const keyword = search.trim().toLowerCase();
  const types = [...new Set(data.map((r) => r.type))];
  const filtered = data
    .filter((r) => (!typeFilter || r.type === typeFilter)
      && (!keyword || [r.tglId, r.forecaster, labelOf(r)].some((v) => String(v || '').toLowerCase().includes(keyword))))
    .map((r) => ({ ...r, rowKey: rowKeyOf(r) }));

  const statusSelect = (row, label, value, options, onChange) => (
    <select
      value={value || ''}
      onChange={(e) => onChange(row, e.target.value)}
      aria-label={`${label} ${labelOf(row)} ${row.tglId}`}
      className={fieldClass({ size: 'sm', className: 'min-w-[10rem]' })}
    >
      {!value && <option value="" disabled>-</option>}
      {withCurrent(options, value).map((s) => <option key={s} value={s}>{s}</option>)}
    </select>
  );

  const columns = [
    { key: 'date', header: 'Tanggal', className: 'whitespace-nowrap font-semibold', render: (r) => r.tglId },
    { key: 'type', header: 'Produk', className: 'whitespace-nowrap', render: (r) => <Badge tone="info">{labelOf(r)}</Badge> },
    { key: 'forecaster', header: 'Forecaster', className: 'min-w-[12rem]', render: (r) => r.forecaster || '-' },
    {
      key: 'qc',
      header: 'Status QC',
      render: (r) => (STATUS_EDITABLE.has(r.type)
        ? statusSelect(r, 'Status QC', r.statusQC, QC_OPTIONS, handleUpdateQC)
        : <Badge>{r.lifecycleStatus || '-'}</Badge>),
    },
    {
      key: 'sosmed',
      header: 'Status sosmed',
      render: (r) => (STATUS_EDITABLE.has(r.type)
        ? statusSelect(r, 'Status sosmed', r.statusSosmed, SOSMED_OPTIONS, handleUpdateSosmed)
        : <span className="text-slate-600">{r.statusSosmed || '-'}</span>),
    },
    ...(isSuperAdmin ? [{
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      sticky: true,
      render: (r) => <RowActions name={`${labelOf(r)} ${r.tglId}`} onDelete={() => handleDeleteRequest(r)} />,
    }] : []),
  ];

  return (
    <div className="space-y-5">
      <AdminPageActions>
        <Button variant="secondary" size="sm" icon={RefreshCw} loading={loading} onClick={loadData}>Muat Ulang</Button>
      </AdminPageActions>

      <p className="flex items-start gap-3 rounded-xl border border-[#FAC016]/50 bg-[#FAC016]/15 px-4 py-3 text-sm text-[#182168]">
        <TriangleAlert size={18} className="shrink-0 mt-0.5 text-[#7a5a00]" aria-hidden="true" />
        <span>
          Perubahan status langsung tersimpan.{' '}
          {isSuperAdmin
            ? 'Menghapus riwayat bersifat permanen; gunakan hanya bila data tidak bisa diperbaiki lewat form produk.'
            : 'Penghapusan riwayat hanya dapat dilakukan superadmin.'}
        </span>
      </p>

      <AdminTable
        columns={columns}
        rows={filtered}
        rowKey="rowKey"
        loading={loading}
        emptyText={data.length > 0 ? 'Tidak ada riwayat yang cocok.' : 'Belum ada riwayat produk.'}
        resetKey={`${keyword}|${typeFilter}`}
        toolbar={(
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Cari tanggal, forecaster, atau produk" className="w-full sm:w-80" />
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter produk" className={fieldClass({ size: 'sm', className: 'sm:!w-52' })}>
              <option value="">Semua produk</option>
              {types.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
            </select>
          </>
        )}
      />

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title="Hapus Permanen"
        message={confirmModal.row ? `Yakin ingin menghapus ${labelOf(confirmModal.row)} tanggal ${confirmModal.row.tglId}? Tindakan ini tidak bisa dibatalkan.` : ''}
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, row: null })}
      />
    </div>
  );
}
