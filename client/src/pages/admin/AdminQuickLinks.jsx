import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';
import { 
  Globe, 
  Wind, 
  Zap, 
  FileText, 
  CloudRain, 
  AlertTriangle, 
  Plus,
} from 'lucide-react';
import { AdminFormPanel, AdminPageActions, AdminTable, RowActions } from '@/components/admin/ui';
import { Button, Field, fieldClass } from '@/components/form';

const AVAILABLE_ICONS = [
  { name: 'Globe', icon: Globe },
  { name: 'Wind', icon: Wind },
  { name: 'Zap', icon: Zap },
  { name: 'FileText', icon: FileText },
  { name: 'CloudRain', icon: CloudRain },
  { name: 'AlertTriangle', icon: AlertTriangle },
];

// Nilai warna tersimpan di database dan dipakai kartu tautan di dashboard; jangan diubah.
const AVAILABLE_COLORS = [
  { label: 'Biru', value: 'bg-blue-600/80 hover:bg-blue-600' },
  { label: 'Hijau', value: 'bg-emerald-600/80 hover:bg-emerald-600' },
  { label: 'Oranye', value: 'bg-orange-600/80 hover:bg-orange-600' },
  { label: 'Nila', value: 'bg-indigo-600/80 hover:bg-indigo-600' },
  { label: 'Biru muda', value: 'bg-sky-600/80 hover:bg-sky-600' },
  { label: 'Merah', value: 'bg-red-600/80 hover:bg-red-600' },
  { label: 'Abu-abu', value: 'bg-slate-600/80 hover:bg-slate-600' },
];

const EMPTY_FORM = { id: null, label: '', url: '', icon: 'Globe', color: 'bg-blue-600/80 hover:bg-blue-600' };

export default function AdminQuickLinks() {
  const [links, setLinks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [panelOpen, setPanelOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getQuickLinks();
      setLinks(data);
    } catch (err) {
      showToast('Gagal memuat data tautan', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const closePanel = () => {
    setPanelOpen(false);
    setIsEditing(false);
    setFormData(EMPTY_FORM);
  };

  const handleEdit = (link) => {
    setFormData({ id: link.id, label: link.label, url: link.url, icon: link.icon, color: link.color });
    setIsEditing(true);
    setPanelOpen(true);
  };

  const handleDelete = (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteQuickLink(id);
      showToast('Tautan berhasil dihapus', 'success');
      loadData();
    } catch (err) {
      showToast('Gagal menghapus tautan', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (isEditing) {
        await api.updateQuickLink(formData.id, formData);
        showToast('Tautan diperbarui!', 'success');
      } else {
        await api.createQuickLink(formData);
        showToast('Tautan ditambahkan!', 'success');
      }
      closePanel();
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan tautan', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    {
      key: 'label',
      header: 'Tautan',
      render: (link) => {
        const IconComp = AVAILABLE_ICONS.find((i) => i.name === link.icon)?.icon || Globe;
        return (
          <div className="flex items-center gap-3 min-w-[180px]">
            <span className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-white ${link.color || 'bg-slate-600'}`}>
              <IconComp size={18} aria-hidden="true" />
            </span>
            <span className="font-semibold">{link.label}</span>
          </div>
        );
      },
    },
    {
      key: 'url',
      header: 'Alamat',
      render: (link) => (
        <a href={link.url} target="_blank" rel="noopener noreferrer" className="block max-w-[28rem] truncate text-[#1A499A] hover:underline" title={link.url}>{link.url}</a>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      sticky: true,
      render: (link) => <RowActions name={link.label} onEdit={() => handleEdit(link)} onDelete={() => handleDelete(link.id)} />,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminPageActions>
        <Button size="sm" icon={Plus} onClick={() => setPanelOpen(true)}>Tambah Tautan</Button>
      </AdminPageActions>

      <AdminTable columns={columns} rows={links} loading={isLoading} emptyText="Belum ada tautan cepat." />

      {panelOpen && (
        <AdminFormPanel title={isEditing ? 'Edit Tautan' : 'Tambah Tautan'} onClose={closePanel} onSubmit={handleSubmit} saving={isSubmitting}>
          <Field label="Nama" htmlFor="ql-label" required>
            <input id="ql-label" required value={formData.label} onChange={(e) => setFormData({ ...formData, label: e.target.value })} placeholder="Contoh: Himawari-9" className={fieldClass()} />
          </Field>
          <Field label="Alamat (URL)" htmlFor="ql-url" required>
            <input id="ql-url" type="url" required value={formData.url} onChange={(e) => setFormData({ ...formData, url: e.target.value })} placeholder="https://..." className={fieldClass()} />
          </Field>
          <Field label="Ikon">
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_ICONS.map(({ name, icon: IconComp }) => {
                const active = formData.icon === name;
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={active}
                    aria-label={`Ikon ${name}`}
                    onClick={() => setFormData({ ...formData, icon: name })}
                    className={`w-11 h-11 rounded-xl border flex items-center justify-center transition ${active ? 'bg-[#1A499A] border-[#1A499A] text-white' : 'bg-white border-[#E6E7E8] text-slate-600 hover:border-[#1A499A]'}`}
                  >
                    <IconComp size={18} />
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="Warna">
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_COLORS.map((color) => {
                const active = formData.color === color.value;
                return (
                  <button
                    key={color.label}
                    type="button"
                    aria-pressed={active}
                    aria-label={`Warna ${color.label}`}
                    title={color.label}
                    onClick={() => setFormData({ ...formData, color: color.value })}
                    className={`w-11 h-11 rounded-xl transition ${color.value.split(' ')[0]} ${active ? 'ring-2 ring-offset-2 ring-[#182168]' : ''}`}
                  />
                );
              })}
            </div>
          </Field>
        </AdminFormPanel>
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title="Hapus Tautan"
        message="Tautan ini akan hilang dari dashboard semua petugas. Lanjutkan?"
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
