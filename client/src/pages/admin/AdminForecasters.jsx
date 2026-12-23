import React, { useState, useEffect, useRef } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';
import { Info, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AdminFormPanel, AdminTable, RowActions, SearchField } from '@/components/admin/ui';
import { Badge, Button, Field, PANEL_CLASS, fieldClass } from '@/components/form';

export default function AdminForecasters() {
  const [forecasters, setForecasters] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [isUploadingTtd, setIsUploadingTtd] = useState(false);
  const [formData, setFormData] = useState({ id: null, name: '', nip: '', ttd: '' });
  const [isSaving, setIsSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const ttdInputRef = useRef(null);
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getForecasters();
      setForecasters(data);
    } catch (err) {
      showToast('Gagal memuat data forecaster', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleEdit = (forecaster) => {
    setFormData({
      id: forecaster.id,
      name: forecaster.name || '',
      nip: forecaster.nip || '',
      ttd: forecaster.ttd || '',
    });
    setIsEditing(true);
  };

  const handleDelete = (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteForecaster(id);
      showToast('Forecaster berhasil dihapus', 'success');
      if (formData.id === id) {
        setIsEditing(false);
        setFormData({ id: null, name: '', nip: '', ttd: '' });
      }
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menghapus forecaster', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isEditing || !formData.id || isSaving) return;
    setIsSaving(true);
    try {
      await api.updateForecaster(formData.id, {
        name: formData.name,
        nip: formData.nip,
      });
      showToast('Data forecaster diperbarui!', 'success');
      setIsEditing(false);
      setFormData({ id: null, name: '', nip: '', ttd: '' });
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan forecaster', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTtdUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !formData.id) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran file TTD maksimal 2MB', 'error');
      return;
    }
    setIsUploadingTtd(true);
    try {
      const fd = new FormData();
      fd.append('ttd', file);
      const res = await api.uploadForecasterTtd(formData.id, fd);
      setFormData((prev) => ({ ...prev, ttd: res.ttd }));
      showToast('Tanda tangan berhasil diunggah!', 'success');
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal mengunggah TTD', 'error');
    } finally {
      setIsUploadingTtd(false);
      if (ttdInputRef.current) ttdInputRef.current.value = '';
    }
  };

  const closePanel = () => {
    setIsEditing(false);
    setFormData({ id: null, name: '', nip: '', ttd: '' });
  };

  const keyword = search.trim().toLowerCase();
  const filtered = forecasters.filter((f) =>
    (!onlyMissing || !f.ttd)
    && (!keyword || [f.name, f.username, f.nip].some((v) => String(v || '').toLowerCase().includes(keyword))));

  const columns = [
    {
      key: 'name',
      header: 'Forecaster',
      render: (f) => (
        <div className="min-w-[180px]">
          <div className="font-semibold">{f.name}</div>
          <div className="text-xs text-slate-600">@{f.username}</div>
        </div>
      ),
    },
    { key: 'nip', header: 'NIP', className: 'whitespace-nowrap', render: (f) => f.nip || '-' },
    {
      key: 'ttd',
      header: 'Tanda tangan',
      render: (f) => (f.ttd ? (
        <span className={`${PANEL_CLASS} h-10 w-24 p-1 flex items-center justify-center`}>
          <img src={f.ttd} alt={`Tanda tangan ${f.name}`} className="max-h-full max-w-full object-contain" />
        </span>
      ) : <Badge tone="warning">Belum ada</Badge>),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      sticky: true,
      render: (f) => <RowActions name={f.username} onEdit={() => handleEdit(f)} onDelete={() => handleDelete(f.id)} />,
    },
  ];

  return (
    <div className="space-y-5">
      <p className="flex items-start gap-3 rounded-xl border border-[#4D99D3]/30 bg-[#4D99D3]/10 px-4 py-3 text-sm text-[#182168]">
        <Info size={18} className="shrink-0 mt-0.5 text-[#1A499A]" aria-hidden="true" />
        <span>
          Daftar ini mengikuti akun berperan Forecaster / Observer. Akun baru ditambahkan lewat{' '}
          <Link to="/admin/users" className="font-semibold text-[#1A499A] hover:underline">Akun Pengguna</Link>.
        </span>
      </p>

      <AdminTable
        columns={columns}
        rows={filtered}
        loading={isLoading}
        emptyText={forecasters.length > 0 ? 'Tidak ada forecaster yang cocok.' : 'Belum ada akun forecaster.'}
        resetKey={`${keyword}|${onlyMissing}`}
        toolbar={(
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Cari nama, username, atau NIP" className="w-full sm:w-80" />
            <label className="flex items-center gap-2 text-[13px] font-semibold text-[#182168] cursor-pointer">
              <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} className="accent-[#1A499A]" />
              Hanya yang belum punya tanda tangan
            </label>
          </>
        )}
      />

      {isEditing && (
        <AdminFormPanel title="Edit Data Forecaster" onClose={closePanel} onSubmit={handleSubmit} saving={isSaving}>
          <Field label="Nama lengkap" htmlFor="fc-name" required>
            <input id="fc-name" required value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="Nama lengkap dengan gelar" className={fieldClass()} />
          </Field>
          <Field label="NIP" htmlFor="fc-nip">
            <input id="fc-nip" value={formData.nip} onChange={(e) => setFormData({ ...formData, nip: e.target.value })} placeholder="Contoh: 199001012015031001" className={fieldClass()} />
          </Field>
          <Field label="Tanda tangan" hint="PNG, JPG, atau WEBP, maks. 2 MB. Langsung tersimpan setelah diunggah.">
            <div className={`${PANEL_CLASS} flex items-center gap-3 p-3`}>
              <span className="h-16 w-32 shrink-0 rounded-lg border border-[#E6E7E8] bg-white p-1 flex items-center justify-center text-xs text-slate-600">
                {formData.ttd ? <img src={formData.ttd} alt="Tanda tangan saat ini" className="max-h-full max-w-full object-contain" /> : 'Belum ada'}
              </span>
              <Button variant="secondary" size="sm" icon={Upload} loading={isUploadingTtd} onClick={() => ttdInputRef.current?.click()}>
                {formData.ttd ? 'Ganti' : 'Unggah'}
              </Button>
              <input ref={ttdInputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleTtdUpload} className="hidden" />
            </div>
          </Field>
        </AdminFormPanel>
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title="Hapus Forecaster"
        message="Yakin ingin menghapus akun forecaster ini dari sistem? Tindakan ini tidak bisa dibatalkan."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
