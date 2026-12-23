import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';
import { Plus, Trash2 } from 'lucide-react';
import { AdminFormPanel, AdminTable, RowActions, SearchField } from '@/components/admin/ui';
import { Badge, Button, Field, fieldClass } from '@/components/form';

const PRODUCT_CATEGORIES = {
  harian: ['Dinamika Atmosfer', 'Himbauan', 'Peringatan Dini'],
  mingguan: ['Musim', 'Regional Dynamic', 'Kelembaban', 'Significant Weather', 'Dinamika Atmosfer', 'Himbauan', 'Peringatan Dini'],
  bandara: ['Peringatan Dini Bandara'],
  aerodrome: ['Aerodrome Warning', 'Wind Shear Warning', 'Remark / Trend'],
  flight: ['Flight Document', 'SIGMET / Catatan Penerbangan'],
};

export default function AdminTemplates({ lockedProduct = null }) {
  const defaultCats = PRODUCT_CATEGORIES[lockedProduct] || PRODUCT_CATEGORIES.harian;
  const [templates, setTemplates] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ id: null, category: defaultCats[0], text: '' });
  const [panelOpen, setPanelOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('All');
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const [isSaving, setIsSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    const cats = PRODUCT_CATEGORIES[lockedProduct] || PRODUCT_CATEGORIES.harian;
    setFormData({ id: null, category: cats[0], text: '' });
    setFilterCategory('All');
    setSearch('');
    setSelectedIds([]);
    setIsEditing(false);
    setPanelOpen(false);
  }, [lockedProduct]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getAllTemplates(lockedProduct);
      setTemplates(data);
    } catch (err) {
      showToast('Gagal memuat data templates', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [lockedProduct]);

  const openCreate = () => {
    setFormData({ id: null, category: filterCategory === 'All' ? defaultCats[0] : filterCategory, text: '' });
    setIsEditing(false);
    setPanelOpen(true);
  };

  const closePanel = () => {
    setPanelOpen(false);
    setIsEditing(false);
    setFormData({ id: null, category: defaultCats[0], text: '' });
  };

  const handleEdit = (tmpl) => {
    setFormData({ id: tmpl.id, category: tmpl.category, text: tmpl.text });
    setIsEditing(true);
    setPanelOpen(true);
  };

  const toggleSelect = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleDelete = async (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      if (id === 'bulk') {
        await Promise.all(selectedIds.map(sid => api.deleteTemplate(sid)));
        showToast(`${selectedIds.length} Template berhasil dihapus`, 'success');
        setSelectedIds([]);
      } else {
        await api.deleteTemplate(id);
        showToast('Template berhasil dihapus', 'success');
        setSelectedIds(prev => prev.filter(i => i !== id));
      }
      loadData();
    } catch (err) {
      showToast('Gagal menghapus template', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (isEditing) {
        await api.updateTemplate(formData.id, { category: formData.category, text: formData.text, product_id: lockedProduct || 'harian' });
        showToast('Template diperbarui!', 'success');
      } else {
        await api.createTemplate({ category: formData.category, text: formData.text, product_id: lockedProduct || 'harian' });
        showToast('Template ditambahkan!', 'success');
      }
      closePanel();
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan template', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  // Kategori bawaan produk + kategori lain yang sudah ada di database.
  const categoryOf = (t) => t.category || 'Tanpa kategori';
  const categories = [...new Set([...defaultCats, ...templates.map(categoryOf)])];
  const keyword = search.trim().toLowerCase();
  const filtered = templates
    .filter((t) => (filterCategory === 'All' || categoryOf(t) === filterCategory)
      && (!keyword || String(t.text || '').toLowerCase().includes(keyword)))
    .sort((a, b) => categories.indexOf(categoryOf(a)) - categories.indexOf(categoryOf(b)));

  const columns = [
    {
      key: 'select',
      header: <span className="sr-only">Pilih</span>,
      className: 'w-10 align-top',
      render: (t) => (
        <input type="checkbox" checked={selectedIds.includes(t.id)} onChange={() => toggleSelect(t.id)} aria-label={`Pilih template ${t.id}`} className="mt-1 accent-[#1A499A] cursor-pointer" />
      ),
    },
    {
      key: 'text',
      header: 'Template',
      className: 'align-top min-w-[11rem]',
      render: (t) => (
        <div className="space-y-1.5">
          <Badge tone="info">{categoryOf(t)}</Badge>
          <p className="leading-relaxed break-words">{t.text}</p>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      sticky: true,
      className: 'align-top',
      render: (t) => <RowActions name={`template ${t.id}`} onEdit={() => handleEdit(t)} onDelete={() => handleDelete(t.id)} />,
    },
  ];

  // Halaman ini juga disematkan di Produk Dashboard, jadi tombolnya di toolbar, bukan di judul halaman.
  return (
    <div className="space-y-5">
      <AdminTable
        columns={columns}
        rows={filtered}
        loading={isLoading}
        emptyText={templates.length > 0 ? 'Tidak ada template yang cocok.' : 'Belum ada template.'}
        resetKey={`${lockedProduct}|${keyword}|${filterCategory}`}
        toolbar={(
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Cari teks template" className="w-full sm:w-72" />
            <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} aria-label="Filter kategori" className={fieldClass({ size: 'sm', className: 'sm:!w-60' })}>
              <option value="All">Semua kategori ({templates.length})</option>
              {categories.map((cat) => <option key={cat} value={cat}>{cat} ({templates.filter((t) => categoryOf(t) === cat).length})</option>)}
            </select>
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              {selectedIds.length > 0 && (
                <Button variant="danger" size="sm" icon={Trash2} onClick={() => setConfirmModal({ isOpen: true, id: 'bulk' })}>Hapus {selectedIds.length} terpilih</Button>
              )}
              <Button size="sm" icon={Plus} onClick={openCreate}>Tambah Template</Button>
            </div>
          </>
        )}
      />

      {panelOpen && (
        <AdminFormPanel title={isEditing ? 'Edit Template' : 'Tambah Template'} onClose={closePanel} onSubmit={handleSubmit} saving={isSaving}>
          <Field label="Kategori" htmlFor="tpl-category">
            <select id="tpl-category" value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} className={fieldClass()}>
              {categories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          </Field>
          <Field label="Teks template" htmlFor="tpl-text" required>
            <textarea id="tpl-text" required rows={12} value={formData.text} onChange={(e) => setFormData({ ...formData, text: e.target.value })} placeholder="Tulis narasi yang akan muncul di Cari Template" className={fieldClass({ className: 'resize-y leading-relaxed' })} />
          </Field>
        </AdminFormPanel>
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title="Hapus Template"
        message={confirmModal.id === 'bulk' ? `Yakin ingin menghapus ${selectedIds.length} template terpilih? Tindakan ini tidak bisa dibatalkan.` : 'Yakin ingin menghapus template ini? Tindakan ini tidak bisa dibatalkan.'}
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
