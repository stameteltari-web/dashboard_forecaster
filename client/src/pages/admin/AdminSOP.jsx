import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';
import { Plus } from 'lucide-react';
import { AdminFormPanel, AdminPageActions, RowActions } from '@/components/admin/ui';
import { Badge, Button, Field, FormCard, SegmentedTabs, fieldClass } from '@/components/form';

const TABS = [
  { id: 'shift_code', label: 'Per kode shift' },
  { id: 'general', label: 'Umum (Pagi/Siang/Malam)' },
];
const SHIFTS = ['Pagi', 'Siang', 'Malam'];
const EMPTY_FORM = { id: null, shift: 'Pagi', task: '' };

/** Daftar tugas bernomor; renderActions(item, idx) = tombol di kanan baris. */
function TaskList({ items, emptyText, renderActions }) {
  if (items.length === 0) return <p className="py-6 text-center text-sm text-slate-600">{emptyText}</p>;
  return (
    <ol className="divide-y divide-[#E6E7E8]">
      {items.map((item, idx) => (
        <li key={item.id || idx} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
          <span className="w-6 h-6 shrink-0 rounded-full bg-[#1A499A]/10 text-[#1A499A] font-display text-xs font-semibold flex items-center justify-center">{idx + 1}</span>
          <p className="flex-1 min-w-0 pt-0.5 text-sm text-[#182168] break-words">{item.task}</p>
          <div className="shrink-0">{renderActions(item, idx)}</div>
        </li>
      ))}
    </ol>
  );
}

export default function AdminSOP() {
  const [activeTab, setActiveTab] = useState('shift_code'); // 'shift_code' | 'general'
  const [shiftCodes, setShiftCodes] = useState([]);
  const [selectedCode, setSelectedCode] = useState('FP');
  const [newCodeTask, setNewCodeTask] = useState('');
  const [savingCodeSop, setSavingCodeSop] = useState(false);

  const [sops, setSops] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const [isSaving, setIsSaving] = useState(false);
  const { showToast } = useToast();

  const loadData = async () => {
    // Tanpa isLoading: muat ulang setelah aksi tidak mengosongkan daftar (posisi gulir tetap).
    try {
      const [data, codes] = await Promise.all([api.getAllSOPs(), api.getShiftCodes()]);
      setSops(data);
      setShiftCodes(codes || []);
    } catch (err) {
      showToast('Gagal memuat data SOP', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const activeShiftCodeObj = shiftCodes.find((c) => c.code === selectedCode) || null;

  const handleSaveShiftCodeTasks = async (nextTasks) => {
    if (!activeShiftCodeObj) return;
    setSavingCodeSop(true);
    try {
      const updated = await api.updateShiftCodeSops(activeShiftCodeObj.code, nextTasks);
      setShiftCodes((prev) => prev.map((c) => (c.code === updated.code ? updated : c)));
      showToast(`SOP untuk shift ${activeShiftCodeObj.code} disimpan`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan SOP shift', 'error');
    } finally {
      setSavingCodeSop(false);
    }
  };

  const handleAddCodeTask = async (e) => {
    e.preventDefault();
    const trimmed = newCodeTask.trim();
    if (!trimmed || !activeShiftCodeObj) return;
    const nextTasks = [...(activeShiftCodeObj.sop_items || []).map((i) => i.task), trimmed];
    setNewCodeTask('');
    await handleSaveShiftCodeTasks(nextTasks);
  };

  const handleDeleteCodeTask = async (idx) => {
    if (!activeShiftCodeObj) return;
    const nextTasks = (activeShiftCodeObj.sop_items || [])
      .filter((_, i) => i !== idx)
      .map((i) => i.task);
    await handleSaveShiftCodeTasks(nextTasks);
  };

  const openCreate = (shift = 'Pagi') => {
    setFormData({ ...EMPTY_FORM, shift });
    setIsEditing(false);
    setPanelOpen(true);
  };

  const closePanel = () => {
    setPanelOpen(false);
    setIsEditing(false);
    setFormData(EMPTY_FORM);
  };

  const handleEdit = (sop) => {
    setFormData({ id: sop.id, shift: sop.shift, task: sop.task });
    setIsEditing(true);
    setPanelOpen(true);
  };

  const handleDelete = async (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteSOP(id);
      showToast('Tugas berhasil dihapus', 'success');
      loadData();
    } catch (err) {
      showToast('Gagal menghapus tugas', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (isEditing) {
        await api.updateSOP(formData.id, { shift: formData.shift, task: formData.task });
        showToast('SOP diperbarui!', 'success');
      } else {
        await api.createSOP({ shift: formData.shift, task: formData.task });
        showToast('SOP ditambahkan!', 'success');
      }
      closePanel();
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan SOP', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const selectableCodes = shiftCodes.filter((c) => !c.is_protected_leave && c.code !== 'L');
  const loadingText = <p className="py-6 text-center text-sm text-slate-600"><i className="fas fa-spinner fa-spin mr-2" aria-hidden="true" />Memuat data...</p>;

  return (
    <div className="space-y-5">
      {activeTab === 'general' && (
        <AdminPageActions>
          <Button size="sm" icon={Plus} onClick={() => openCreate()}>Tambah Tugas</Button>
        </AdminPageActions>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <SegmentedTabs items={TABS} value={activeTab} onChange={setActiveTab} />
        <p className="text-[13px] text-slate-600">
          {activeTab === 'general' ? 'Dipakai bila petugas tidak punya jadwal terbit hari itu.' : 'Tampil di dashboard sesuai kode shift di jadwal dinas.'}
        </p>
      </div>

      {activeTab === 'shift_code' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <FormCard title="Kode shift" subtitle="Angka di bawah kode = jumlah tugas.">
            {isLoading ? loadingText : (
              <div className="grid grid-cols-4 lg:grid-cols-3 gap-2">
                {selectableCodes.map((sc) => {
                  const active = selectedCode === sc.code;
                  return (
                    <button
                      key={sc.code}
                      type="button"
                      onClick={() => setSelectedCode(sc.code)}
                      aria-pressed={active}
                      title={sc.name}
                      style={active ? undefined : { backgroundColor: sc.color_hex, color: sc.text_color_hex }}
                      className={`rounded-xl border px-2 py-2 font-display text-sm font-semibold transition ${
                        active ? 'bg-[#182168] border-[#182168] text-white ring-2 ring-[#FAC016]' : 'border-[#E6E7E8] hover:border-[#1A499A]'
                      }`}
                    >
                      {sc.code}
                      <span className="block text-xs font-medium">{(sc.sop_items || []).length}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </FormCard>

          <FormCard
            className="lg:col-span-2"
            title={activeShiftCodeObj ? `${activeShiftCodeObj.code} · ${activeShiftCodeObj.name}` : 'Tugas shift'}
            actions={activeShiftCodeObj && (
              <Badge>
                {activeShiftCodeObj.start_time
                  ? `${activeShiftCodeObj.start_time.slice(0, 5)}–${activeShiftCodeObj.end_time.slice(0, 5)} WITA`
                  : 'Tanpa jam dinas'}
              </Badge>
            )}
          >
            {activeShiftCodeObj ? (
              <div className="space-y-4">
                <form onSubmit={handleAddCodeTask} className="flex gap-2">
                  <input
                    required
                    value={newCodeTask}
                    onChange={(e) => setNewCodeTask(e.target.value)}
                    aria-label={`Tugas baru untuk shift ${activeShiftCodeObj.code}`}
                    placeholder={`Tugas baru untuk shift ${activeShiftCodeObj.code}`}
                    className={fieldClass()}
                  />
                  <Button type="submit" icon={Plus} loading={savingCodeSop}>Tambah</Button>
                </form>
                <TaskList
                  items={activeShiftCodeObj.sop_items || []}
                  emptyText={`Belum ada SOP khusus untuk shift ${activeShiftCodeObj.code}.`}
                  renderActions={(item, idx) => (
                    <RowActions name={`tugas ${idx + 1}`} onDelete={savingCodeSop ? undefined : () => handleDeleteCodeTask(idx)} />
                  )}
                />
              </div>
            ) : isLoading ? loadingText : <p className="py-6 text-center text-sm text-slate-600">Pilih kode shift.</p>}
          </FormCard>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
          {SHIFTS.map((shift) => (
            <FormCard
              key={shift}
              title={`Shift ${shift}`}
              actions={<Button variant="secondary" size="sm" icon={Plus} onClick={() => openCreate(shift)} aria-label={`Tambah tugas shift ${shift}`}>Tambah</Button>}
            >
              {isLoading ? loadingText : (
                <TaskList
                  items={sops.filter((s) => s.shift === shift)}
                  emptyText="Belum ada tugas untuk shift ini."
                  renderActions={(sop, idx) => (
                    <RowActions name={`tugas ${idx + 1} shift ${shift}`} onEdit={() => handleEdit(sop)} onDelete={() => handleDelete(sop.id)} />
                  )}
                />
              )}
            </FormCard>
          ))}
        </div>
      )}

      {panelOpen && (
        <AdminFormPanel title={isEditing ? 'Edit Tugas SOP' : 'Tambah Tugas SOP'} onClose={closePanel} onSubmit={handleSubmit} saving={isSaving}>
          <Field label="Shift" htmlFor="sop-shift">
            <select id="sop-shift" value={formData.shift} onChange={(e) => setFormData({ ...formData, shift: e.target.value })} className={fieldClass()}>
              {SHIFTS.map((sh) => <option key={sh} value={sh}>Shift {sh}</option>)}
            </select>
          </Field>
          <Field label="Tugas" htmlFor="sop-task" required>
            <textarea id="sop-task" required rows={5} value={formData.task} onChange={(e) => setFormData({ ...formData, task: e.target.value })} placeholder="Contoh: Mengirim Prospek Cuaca ke Provinsi" className={fieldClass({ className: 'resize-y' })} />
          </Field>
        </AdminFormPanel>
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title="Hapus Tugas SOP"
        message="Yakin ingin menghapus tugas ini dari SOP? Tindakan ini tidak bisa dibatalkan."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
