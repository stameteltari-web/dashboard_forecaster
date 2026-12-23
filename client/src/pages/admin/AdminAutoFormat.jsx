import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';
import { Plus } from 'lucide-react';
import { AdminFormPanel, AdminPageActions, AdminTable, RowActions, SearchField } from '@/components/admin/ui';
import { Badge, Button, Field, fieldClass } from '@/components/form';

const FORM_TARGETS = [
  { id: 'harian', label: 'Harian' },
  { id: 'mingguan', label: 'Mingguan' },
  { id: 'bandara', label: 'Bandara' },
  { id: 'aerodrome', label: 'Aerodrome' },
  { id: 'flight', label: 'Flight Doc' },
];

const DEFAULT_APPLIED = FORM_TARGETS.map((f) => f.id);
const EMPTY_FORM = { id: null, word: '', format_type: 'bold', applied_forms: DEFAULT_APPLIED };
const FORMATS = {
  bold: { label: 'Tebal', preview: 'font-bold' },
  italic: { label: 'Miring', preview: 'italic' },
  underline: { label: 'Garis bawah', preview: 'underline underline-offset-2' },
};
const targetsOf = (rule) => (Array.isArray(rule.applied_forms) && rule.applied_forms.length > 0 ? rule.applied_forms : DEFAULT_APPLIED);

export default function AdminAutoFormat() {
  const [rules, setRules] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [panelOpen, setPanelOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const [isSaving, setIsSaving] = useState(false);
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getAutoFormats();
      setRules(data);
    } catch (err) {
      showToast('Gagal memuat data auto format', 'error');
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

  const handleEdit = (rule) => {
    setFormData({
      id: rule.id,
      word: rule.word,
      format_type: rule.format_type,
      applied_forms: targetsOf(rule),
    });
    setIsEditing(true);
    setPanelOpen(true);
  };

  const toggleFormTarget = (formId) => {
    setFormData((prev) => {
      const current = prev.applied_forms || [];
      const next = current.includes(formId) ? current.filter((f) => f !== formId) : [...current, formId];
      return { ...prev, applied_forms: next };
    });
  };

  const handleDelete = async (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteAutoFormat(id);
      showToast('Aturan berhasil dihapus', 'success');
      loadData();
    } catch (err) {
      showToast('Gagal menghapus aturan', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      const payload = {
        word: formData.word,
        format_type: formData.format_type,
        applied_forms: formData.applied_forms?.length ? formData.applied_forms : DEFAULT_APPLIED,
      };
      if (isEditing) {
        await api.updateAutoFormat(formData.id, payload);
        showToast('Aturan diperbarui!', 'success');
      } else {
        await api.createAutoFormat(payload);
        showToast('Aturan ditambahkan!', 'success');
      }
      closePanel();
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan aturan', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const keyword = search.trim().toLowerCase();
  const filtered = rules.filter((r) => !keyword || String(r.word || '').toLowerCase().includes(keyword));

  const columns = [
    { key: 'word', header: 'Kata / frasa', className: 'min-w-[12rem]', render: (r) => <span className={FORMATS[r.format_type]?.preview}>{r.word}</span> },
    { key: 'format', header: 'Format', className: 'whitespace-nowrap', render: (r) => <Badge tone="info">{FORMATS[r.format_type]?.label || r.format_type}</Badge> },
    {
      key: 'targets',
      header: 'Berlaku di',
      render: (r) => {
        const targets = targetsOf(r);
        return targets.length === FORM_TARGETS.length ? 'Semua form' : (
          <div className="flex flex-wrap gap-1.5">
            {targets.map((id) => <Badge key={id}>{FORM_TARGETS.find((f) => f.id === id)?.label || id}</Badge>)}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      sticky: true,
      render: (r) => <RowActions name={r.word} onEdit={() => handleEdit(r)} onDelete={() => handleDelete(r.id)} />,
    },
  ];

  return (
    <div className="space-y-5">
      <AdminPageActions>
        <Button size="sm" icon={Plus} onClick={() => setPanelOpen(true)}>Tambah Aturan</Button>
      </AdminPageActions>

      <AdminTable
        columns={columns}
        rows={filtered}
        loading={isLoading}
        emptyText={rules.length > 0 ? 'Tidak ada aturan yang cocok.' : 'Belum ada aturan format otomatis.'}
        resetKey={keyword}
        toolbar={<SearchField value={search} onChange={setSearch} placeholder="Cari kata atau frasa" className="w-full sm:w-80" />}
      />

      {panelOpen && (
        <AdminFormPanel
          title={isEditing ? 'Edit Aturan' : 'Tambah Aturan'}
          subtitle="Diterapkan otomatis sebelum PDF dibuat."
          onClose={closePanel}
          onSubmit={handleSubmit}
          saving={isSaving}
        >
          <Field label="Kata / frasa" htmlFor="af-word" required>
            <input id="af-word" required value={formData.word} onChange={(e) => setFormData({ ...formData, word: e.target.value })} placeholder="Contoh: Hujan Sedang" className={fieldClass()} />
          </Field>
          <Field label="Format" htmlFor="af-format">
            <select id="af-format" value={formData.format_type} onChange={(e) => setFormData({ ...formData, format_type: e.target.value })} className={fieldClass()}>
              {Object.entries(FORMATS).map(([id, f]) => <option key={id} value={id}>{f.label}</option>)}
            </select>
          </Field>
          <Field label="Berlaku di form" hint="Bila tidak ada yang dipilih, aturan berlaku di semua form.">
            <div className="grid grid-cols-2 gap-2">
              {FORM_TARGETS.map((ft) => {
                const checked = (formData.applied_forms || []).includes(ft.id);
                return (
                  <label
                    key={ft.id}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-[13px] font-semibold cursor-pointer transition ${
                      checked ? 'border-[#1A499A] bg-[#1A499A]/5 text-[#182168]' : 'border-[#E6E7E8] bg-white text-slate-600'
                    }`}
                  >
                    <input type="checkbox" checked={checked} onChange={() => toggleFormTarget(ft.id)} className="accent-[#1A499A]" />
                    {ft.label}
                  </label>
                );
              })}
            </div>
          </Field>
        </AdminFormPanel>
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title="Hapus Aturan"
        message="Yakin ingin menghapus aturan format otomatis ini? Tindakan ini tidak bisa dibatalkan."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
