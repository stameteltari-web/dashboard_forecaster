import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';
import { Eye, EyeOff, Plus } from 'lucide-react';
import { AdminFormPanel, AdminPageActions, AdminTable, RowActions } from '@/components/admin/ui';
import { Badge, Button, Field, fieldClass } from '@/components/form';

export default function AdminTicker() {
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [content, setContent] = useState('');
  const [panelOpen, setPanelOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getTickerAdmin();
      setMessages(data);
    } catch (err) {
      showToast('Gagal memuat teks berjalan', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const closePanel = () => {
    setPanelOpen(false);
    setContent('');
  };

  const handleToggle = async (id) => {
    try {
      await api.toggleTicker(id);
      showToast('Status diperbarui!', 'success');
      setMessages(messages.map(m => m.id === id ? { ...m, is_active: !m.is_active } : m));
    } catch (err) {
      showToast('Gagal memperbarui status', 'error');
    }
  };

  const handleDelete = (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteTicker(id);
      showToast('Pesan berhasil dihapus', 'success');
      setMessages(messages.filter(m => m.id !== id));
    } catch (err) {
      showToast('Gagal menghapus pesan', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) return;
    
    setIsSubmitting(true);
    try {
      const newMessage = await api.createTicker({ content });
      showToast('Teks berjalan ditambahkan!', 'success');
      setMessages([newMessage, ...messages]);
      closePanel();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan pesan', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns = [
    { key: 'content', header: 'Pesan', className: 'min-w-[16rem]', render: (m) => <p className="leading-relaxed break-words">{m.content}</p> },
    {
      key: 'created',
      header: 'Dibuat',
      className: 'whitespace-nowrap',
      render: (m) => new Date(m.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    },
    { key: 'status', header: 'Status', className: 'whitespace-nowrap', render: (m) => <Badge tone={m.is_active ? 'success' : 'neutral'}>{m.is_active ? 'Tampil' : 'Disembunyikan'}</Badge> },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      sticky: true,
      render: (m) => (
        <RowActions name="pesan" onDelete={() => handleDelete(m.id)}>
          <Button
            variant="secondary"
            size="sm"
            icon={m.is_active ? EyeOff : Eye}
            onClick={() => handleToggle(m.id)}
            aria-label={m.is_active ? 'Sembunyikan pesan' : 'Tampilkan pesan'}
            title={m.is_active ? 'Sembunyikan' : 'Tampilkan'}
          />
        </RowActions>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <AdminPageActions>
        <Button size="sm" icon={Plus} onClick={() => setPanelOpen(true)}>Tambah Pesan</Button>
      </AdminPageActions>

      <AdminTable columns={columns} rows={messages} loading={isLoading} emptyText="Belum ada teks berjalan." />

      {panelOpen && (
        <AdminFormPanel title="Tambah Pesan" subtitle="Pesan tampil bergantian di bagian atas portal." onClose={closePanel} onSubmit={handleSubmit} saving={isSubmitting} submitLabel="Terbitkan">
          <Field label="Pesan" htmlFor="ticker-content" required>
            <textarea id="ticker-content" required rows={5} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Tulis informasi untuk petugas" className={fieldClass({ className: 'resize-y' })} />
          </Field>
        </AdminFormPanel>
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title="Hapus Pesan"
        message="Yakin ingin menghapus pesan ini secara permanen? Tindakan ini tidak dapat dibatalkan."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
