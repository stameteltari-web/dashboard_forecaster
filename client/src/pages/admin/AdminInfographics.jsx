import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  GripVertical,
  Layers,
  CheckCircle2,
  XCircle,
  FileCode2,
  FolderOpen,
  Star,
  Sparkles,
  Pencil,
  AlertTriangle,
} from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';
import InfographicEjsEditor from '../../components/admin/InfographicEjsEditor';
import InfographicEventPanel from '../../components/admin/InfographicEventPanel';

/** Slide tanpa grup (impor lama) dianggap milik grup bawaan. */
function normalizeSlides(list, groups) {
  const def = (groups || []).find((g) => g.isDefault);
  return (list || []).map((s) => ({ ...s, group_id: s.group_id || def?.id || null }));
}

export default function AdminInfographics({ lockedFormId = null }) {
  const { showToast } = useToast();

  const [forms, setForms] = useState([]);
  const [selectedFormId, setSelectedFormId] = useState(lockedFormId);
  const [slides, setSlides] = useState([]);
  const [isLoadingForms, setIsLoadingForms] = useState(true);
  const [isLoadingSlides, setIsLoadingSlides] = useState(false);

  const [newSlideName, setNewSlideName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [editingSlide, setEditingSlide] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState({ isOpen: false, slide: null });
  const [draggedId, setDraggedId] = useState(null);

  // Grup infografis (migration 035)
  const [groups, setGroups] = useState([]);
  const [groupsReady, setGroupsReady] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [groupBusy, setGroupBusy] = useState('');
  const [renaming, setRenaming] = useState(null); // { id, name }
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(null);

  const loadForms = useCallback(async () => {
    setIsLoadingForms(true);
    try {
      const res = await api.getInfographicForms();
      const list = res.data || [];
      setForms(list);
      setSelectedFormId((prev) => lockedFormId || prev || list[0]?.id || null);
    } catch (err) {
      showToast(err.message || 'Gagal memuat daftar form', 'error');
    } finally {
      setIsLoadingForms(false);
    }
  }, [showToast]);

  const loadSlides = useCallback(async (formId) => {
    if (!formId) return;
    setIsLoadingSlides(true);
    try {
      const res = await api.getInfographicSlides(formId);
      const nextGroups = res.groups || [];
      setGroups(nextGroups);
      setGroupsReady(Boolean(res.groupsReady));
      setSlides(normalizeSlides(res.data, nextGroups));
      setSelectedGroupId((prev) => (nextGroups.some((g) => g.id === prev)
        ? prev
        : (nextGroups.find((g) => g.isDefault) || nextGroups[0])?.id || null));
    } catch (err) {
      showToast(err.message || 'Gagal memuat daftar slide', 'error');
    } finally {
      setIsLoadingSlides(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadForms();
  }, [loadForms]);

  useEffect(() => {
    if (lockedFormId) {
      setSelectedFormId(lockedFormId);
    }
  }, [lockedFormId]);

  useEffect(() => {
    if (selectedFormId) {
      loadSlides(selectedFormId);
    }
  }, [selectedFormId, loadSlides]);

  const selectedForm = forms.find((f) => f.id === selectedFormId) || null;
  const selectedGroup = groupsReady ? groups.find((g) => g.id === selectedGroupId) || null : null;
  const normalGroups = groups.filter((g) => g.kind === 'normal');
  const activeGroupCount = groups.filter((g) => g.isActive).length;
  // Daftar slide yang tampil: per grup biasa terpilih (atau semua bila grup belum tersedia).
  const visibleSlides = groupsReady
    ? (selectedGroup?.kind === 'normal' ? slides.filter((s) => s.group_id === selectedGroup.id) : [])
    : slides;

  const applyGroups = (nextGroups) => {
    setGroups(nextGroups);
    setSlides((prev) => normalizeSlides(prev, nextGroups));
  };

  const runGroup = async (key, fn, okMessage) => {
    setGroupBusy(key);
    try {
      const res = await fn();
      if (res?.data) applyGroups(res.data);
      if (okMessage) showToast(okMessage, 'success');
      return res;
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui grup', 'error');
      return null;
    } finally {
      setGroupBusy('');
    }
  };

  const handleCreateGroup = async (kind) => {
    const name = newGroupName.trim();
    if (!name || !selectedFormId) return;
    const res = await runGroup(`create-${kind}`, () => api.createInfographicGroup(selectedFormId, {
      name,
      kind,
      baseGroupId: kind === 'event' ? (selectedGroup?.kind === 'normal' ? selectedGroup.id : undefined) : undefined,
    }), kind === 'event' ? 'Grup event dibuat. Unggah latar lalu aktifkan.' : 'Grup baru dibuat');
    if (res) {
      setNewGroupName('');
      setSelectedGroupId(res.groupId);
    }
  };

  const handleRenameGroup = async (e) => {
    e.preventDefault();
    if (!renaming?.name.trim()) return;
    const res = await runGroup('rename', () => api.updateInfographicGroup(renaming.id, { name: renaming.name.trim() }), 'Nama grup diperbarui');
    if (res) setRenaming(null);
  };

  const executeDeleteGroup = async () => {
    const g = confirmDeleteGroup;
    setConfirmDeleteGroup(null);
    if (!g) return;
    const res = await runGroup('delete', () => api.deleteInfographicGroup(g.id), 'Grup dihapus');
    if (res) setSelectedGroupId((res.data || []).find((x) => x.isDefault)?.id || null);
  };

  const handleMoveSlideGroup = async (slide, groupId) => {
    try {
      await api.updateInfographicSlide(slide.id, { group_id: groupId });
      const target = groups.find((g) => g.id === groupId);
      showToast(`"${slide.slide_name}" dipindah ke grup ${target?.name || ''}`, 'success');
      await loadSlides(selectedFormId);
    } catch (err) {
      showToast(err.message || 'Gagal memindah halaman', 'error');
    }
  };

  const handleCreateSlide = async (e) => {
    e.preventDefault();
    if (!selectedFormId || !newSlideName.trim()) return;
    setIsCreating(true);
    try {
      const res = await api.createInfographicSlide(selectedFormId, {
        slide_name: newSlideName.trim(),
        ...(selectedGroup?.kind === 'normal' ? { group_id: selectedGroup.id } : {}),
      });
      setNewSlideName('');
      showToast('Slide baru berhasil ditambahkan!', 'success');
      await Promise.all([loadSlides(selectedFormId), loadForms()]);
      setEditingSlide(res.data);
    } catch (err) {
      showToast(err.message || 'Gagal membuat slide', 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const handleDuplicateSlide = async (slide) => {
    try {
      await api.createInfographicSlide(slide.form_id, {
        slide_name: `${slide.slide_name} (Copy)`,
        ejs_content: slide.ejs_content,
        dummy_data_json: slide.dummy_data_json,
        is_active: slide.is_active,
        ...(groupsReady && slide.group_id ? { group_id: slide.group_id } : {}),
      });
      showToast('Slide berhasil diduplikat', 'success');
      await Promise.all([loadSlides(selectedFormId), loadForms()]);
    } catch (err) {
      showToast(err.message || 'Gagal menduplikat slide', 'error');
    }
  };

  const handleToggleActive = async (slide) => {
    try {
      await api.updateInfographicSlide(slide.id, {
        is_active: !slide.is_active,
      });
      showToast(
        `Slide "${slide.slide_name}" ${!slide.is_active ? 'diaktifkan' : 'dinonaktifkan'}`,
        'info'
      );
      await Promise.all([loadSlides(selectedFormId), loadForms()]);
    } catch (err) {
      showToast(err.message || 'Gagal mengubah status slide', 'error');
    }
  };

  const executeDelete = async () => {
    const slide = confirmDelete.slide;
    setConfirmDelete({ isOpen: false, slide: null });
    if (!slide) return;
    try {
      await api.deleteInfographicSlide(slide.id);
      showToast('Slide berhasil dihapus', 'success');
      await Promise.all([loadSlides(selectedFormId), loadForms()]);
    } catch (err) {
      showToast(err.message || 'Gagal menghapus slide', 'error');
    }
  };

  // nextSlides = urutan baru slide yang tampil (satu grup); slide grup lain tidak disentuh.
  const commitReorder = async (nextSlides) => {
    const others = slides.filter((s) => !nextSlides.some((n) => n.id === s.id));
    setSlides([...nextSlides.map((s, i) => ({ ...s, slide_order: i + 1 })), ...others]);
    try {
      const orderedIds = nextSlides.map((s) => s.id);
      const res = await api.reorderInfographicSlides(selectedFormId, orderedIds);
      setSlides(normalizeSlides(res.data || nextSlides, groups));
      showToast('Urutan slide diperbarui', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui urutan slide', 'error');
      loadSlides(selectedFormId);
    }
  };

  const moveSlide = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= visibleSlides.length) return;
    const copy = [...visibleSlides];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    commitReorder(copy);
  };

  const handleDropOnSlide = (targetId) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const fromIdx = visibleSlides.findIndex((s) => s.id === draggedId);
    const toIdx = visibleSlides.findIndex((s) => s.id === targetId);
    setDraggedId(null);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...visibleSlides];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    commitReorder(copy);
  };

  if (editingSlide) {
    return (
      <InfographicEjsEditor
        slide={editingSlide}
        form={selectedForm}
        onClose={() => {
          setEditingSlide(null);
          loadSlides(selectedFormId);
          loadForms();
        }}
        onSaved={(updated) => {
          setEditingSlide(updated);
          loadSlides(selectedFormId);
          loadForms();
        }}
      />
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-fade-in-up">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#1A499A] text-white flex items-center justify-center shadow-md">
            <Layers size={22} />
          </div>
          <div>
            <h1 className="text-lg font-black text-[#182168] tracking-tight">
              Template Infografis EJS
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Kelola slide carousel infografis (1080×1350px) yang terhubung dengan form dinamis sistem.
            </p>
          </div>
        </div>
      </div>

      {/* Form Selector Cards */}
      {!lockedFormId && (
      <div>
        <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500 mb-3 ml-1">
          Pilih Form Sumber Data
        </h2>
        {isLoadingForms ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400">
            Memuat daftar form...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {forms.map((form) => {
              const isSelected = form.id === selectedFormId;
              return (
                <button
                  key={form.id}
                  type="button"
                  onClick={() => setSelectedFormId(form.id)}
                  className={`text-left p-5 rounded-2xl border-2 transition-all ${
                    isSelected
                      ? 'bg-blue-50/60 border-[#1A499A] shadow-md'
                      : 'bg-white border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-[10px] font-bold uppercase">
                        {form.id}
                      </span>
                      <h3 className="text-sm font-black text-[#182168] mt-2">{form.label}</h3>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-black ${
                        form.slideCount > 0
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {form.slideCount} Slide
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">
                    {form.description}
                  </p>
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                    <span>{form.fields?.length || 0} Variabel Input</span>
                    <span>{form.activeCount} Aktif</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Slides Management for Selected Form */}
      {selectedForm && !groupsReady && !isLoadingSlides && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <span>Fitur <b>grup infografis</b> dan <b>grup event</b> aktif setelah migration 035 dijalankan (<code>npm run db:migrate</code>). Sampai saat itu semua slide aktif dipakai seperti biasa.</span>
        </div>
      )}

      {selectedForm && (
        <div className={groupsReady ? 'grid gap-6 lg:grid-cols-[290px_minmax(0,1fr)] items-start' : ''}>
        {groupsReady && (
          <aside className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-slate-50/60">
              <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
                <FolderOpen size={13} /> Grup Infografis
              </h2>
              <p className="text-[11px] text-slate-400 mt-1">
                Grup aktif bila minimal 1 halamannya aktif. Bila lebih dari 1 grup aktif ({activeGroupCount} sekarang), pengguna memilih grup saat preview, unduh, dan kirim sosmed.
              </p>
            </div>
            <ul className="p-2 space-y-1">
              {groups.map((g) => {
                const isSel = g.id === selectedGroupId;
                return (
                  <li key={g.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedGroupId(g.id)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${
                        isSel ? 'border-[#1A499A] bg-blue-50/70' : 'border-transparent hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${g.isActive ? 'bg-emerald-500' : 'bg-slate-300'}`} title={g.isActive ? 'Aktif' : 'Tidak aktif'} />
                        {g.kind === 'event' && <Sparkles size={13} className="text-amber-500 shrink-0" />}
                        <span className="text-xs font-bold text-slate-800 truncate">{g.name}</span>
                        {g.isDefault && (
                          <span className="ml-auto shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[9px] font-black uppercase">
                            <Star size={9} /> Bawaan
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 pl-4">
                        {g.kind === 'event'
                          ? `Event · dasar: ${g.baseName || '—'} · ${g.eventEnabled ? 'ON' : 'OFF'}`
                          : `${g.activeCount}/${g.slideCount} halaman aktif`}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="p-3 border-t border-slate-100 space-y-2">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                maxLength={100}
                placeholder="Nama grup (mis. Lama, HUT RI)"
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-[#1A499A]"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!newGroupName.trim() || Boolean(groupBusy)}
                  onClick={() => handleCreateGroup('normal')}
                  className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-xl bg-[#1A499A] hover:bg-[#182168] text-white text-[11px] font-black uppercase disabled:opacity-50"
                >
                  <Plus size={12} /> Grup
                </button>
                <button
                  type="button"
                  disabled={!newGroupName.trim() || Boolean(groupBusy)}
                  onClick={() => handleCreateGroup('event')}
                  title="Grup event: memakai halaman grup lain, hanya ganti latar belakang"
                  className="inline-flex items-center justify-center gap-1 px-2 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-black uppercase disabled:opacity-50"
                >
                  <Sparkles size={12} /> Event
                </button>
              </div>
            </div>
          </aside>
        )}

        <div className="space-y-4 min-w-0">
        {selectedGroup && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-5 py-3 flex flex-wrap items-center gap-2">
            {renaming?.id === selectedGroup.id ? (
              <form onSubmit={handleRenameGroup} className="flex items-center gap-2 mr-auto">
                <input
                  autoFocus
                  value={renaming.name}
                  maxLength={100}
                  onChange={(e) => setRenaming({ ...renaming, name: e.target.value })}
                  className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold focus:outline-none focus:border-[#1A499A]"
                />
                <button type="submit" disabled={groupBusy === 'rename'} className="px-3 py-1.5 rounded-lg bg-[#1A499A] text-white text-xs font-bold">Simpan</button>
                <button type="button" onClick={() => setRenaming(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600">Batal</button>
              </form>
            ) : (
              <h2 className="mr-auto text-sm font-black text-[#182168] flex items-center gap-2">
                {selectedGroup.kind === 'event' ? <Sparkles size={15} className="text-amber-500" /> : <FolderOpen size={15} className="text-[#1A499A]" />}
                Grup: {selectedGroup.name}
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${selectedGroup.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                  {selectedGroup.isActive ? 'Aktif' : 'Tidak aktif'}
                </span>
              </h2>
            )}
            <button
              type="button"
              onClick={() => setRenaming({ id: selectedGroup.id, name: selectedGroup.name })}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-bold"
            >
              <Pencil size={12} /> Ubah nama
            </button>
            {selectedGroup.kind === 'normal' && !selectedGroup.isDefault && (
              <button
                type="button"
                disabled={groupBusy === 'default'}
                onClick={() => runGroup('default', () => api.updateInfographicGroup(selectedGroup.id, { isDefault: true }), `"${selectedGroup.name}" menjadi grup bawaan`)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50 text-[11px] font-bold"
              >
                <Star size={12} /> Jadikan bawaan
              </button>
            )}
            {!selectedGroup.isDefault && (
              <button
                type="button"
                onClick={() => setConfirmDeleteGroup(selectedGroup)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-bold"
              >
                <Trash2 size={12} /> Hapus grup
              </button>
            )}
          </div>
        )}

        {selectedGroup?.kind === 'event' ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <p className="text-xs text-slate-500 mb-4">
              Grup event memakai halaman aktif grup dasar dan <b>hanya mengganti latar belakang</b>. Teks, tata letak, dan data tidak berubah.
            </p>
            <InfographicEventPanel
              group={selectedGroup}
              groups={groups}
              slides={slides}
              onGroupsChange={applyGroups}
            />
          </div>
        ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-50/60">
            <div>
              <h2 className="text-sm font-black text-[#182168] uppercase tracking-wider flex items-center gap-2">
                <FileCode2 size={16} className="text-[#1A499A]" />
                Daftar Slide: {selectedForm.label}{selectedGroup ? ` · ${selectedGroup.name}` : ''}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Seret baris atau gunakan tombol panah untuk mengatur urutan slide carousel.
              </p>
            </div>

            <form onSubmit={handleCreateSlide} className="flex items-center gap-2">
              <input
                type="text"
                required
                value={newSlideName}
                onChange={(e) => setNewSlideName(e.target.value)}
                placeholder="Nama slide (misal: Slide 1 Cover)"
                className="bg-white border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-semibold focus:outline-none focus:border-[#1A499A] w-56 sm:w-64"
              />
              <button
                type="submit"
                disabled={isCreating || !newSlideName.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1A499A] hover:bg-[#182168] disabled:opacity-60 text-white text-xs font-black uppercase tracking-wider shadow-sm transition-colors"
              >
                <Plus size={14} />
                {isCreating ? 'Membuat...' : 'Tambah Slide'}
              </button>
            </form>
          </div>

          <div className="p-5">
            {isLoadingSlides ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Memuat daftar slide...
              </div>
            ) : visibleSlides.length === 0 ? (
              <div className="py-12 text-center border-2 border-dashed border-slate-200 rounded-2xl">
                <Layers size={32} className="mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-bold text-slate-600">
                  {groupsReady ? 'Belum ada halaman di grup ini' : 'Belum ada template slide EJS untuk form ini'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Masukkan nama slide di atas lalu klik &quot;Tambah Slide&quot; untuk mulai mendesain.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleSlides.map((slide, idx) => (
                  <div
                    key={slide.id}
                    draggable
                    onDragStart={() => setDraggedId(slide.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropOnSlide(slide.id)}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border transition-all ${
                      draggedId === slide.id
                        ? 'border-blue-400 bg-blue-50/50 opacity-75'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        title="Seret untuk ubah urutan"
                        className="text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing"
                      >
                        <GripVertical size={18} />
                      </span>

                      <span className="w-8 h-8 rounded-lg bg-[#182168] text-white flex items-center justify-center text-xs font-black shrink-0">
                        {slide.slide_order}
                      </span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-slate-800 truncate">
                            {slide.slide_name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(slide)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              slide.is_active
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {slide.is_active ? (
                              <>
                                <CheckCircle2 size={11} /> Aktif
                              </>
                            ) : (
                              <>
                                <XCircle size={11} /> Nonaktif
                              </>
                            )}
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Diperbarui: {new Date(slide.updated_at).toLocaleString('id-ID')}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 self-end sm:self-center">
                      {groupsReady && normalGroups.length > 1 && (
                        <select
                          value={slide.group_id || ''}
                          onChange={(e) => handleMoveSlideGroup(slide, Number(e.target.value))}
                          title="Pindahkan ke grup"
                          aria-label="Pindahkan ke grup"
                          className="max-w-[140px] bg-white border border-slate-200 rounded-lg px-2 py-2 text-[11px] font-semibold text-slate-600 focus:outline-none focus:border-[#1A499A]"
                        >
                          {normalGroups.map((g) => (
                            <option key={g.id} value={g.id}>Grup: {g.name}</option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => moveSlide(idx, -1)}
                        disabled={idx === 0}
                        title="Naikkan urutan"
                        className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSlide(idx, 1)}
                        disabled={idx === visibleSlides.length - 1}
                        title="Turunkan urutan"
                        className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-30"
                      >
                        <ArrowDown size={14} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingSlide(slide)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
                      >
                        <Edit3 size={13} />
                        Buka Editor EJS
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDuplicateSlide(slide)}
                        title="Duplikat slide"
                        className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        <Copy size={14} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmDelete({ isOpen: true, slide })}
                        title="Hapus slide"
                        className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        )}
        </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmDelete.isOpen}
        title="Hapus Slide Infografis?"
        message={`Slide "${confirmDelete.slide?.slide_name || ''}" akan dihapus permanen.`}
        onConfirm={executeDelete}
        onCancel={() => setConfirmDelete({ isOpen: false, slide: null })}
        confirmText="Hapus"
        type="danger"
      />
      <ConfirmModal
        isOpen={Boolean(confirmDeleteGroup)}
        title="Hapus Grup Infografis?"
        message={confirmDeleteGroup?.kind === 'event'
          ? `Grup event "${confirmDeleteGroup?.name || ''}" dan gambar latarnya akan dihapus. Halaman grup dasar tidak terpengaruh.`
          : `Grup "${confirmDeleteGroup?.name || ''}" akan dihapus. Grup harus kosong (pindahkan halamannya dulu).`}
        onConfirm={executeDeleteGroup}
        onCancel={() => setConfirmDeleteGroup(null)}
        confirmText="Hapus"
        type="danger"
      />
    </div>
  );
}
