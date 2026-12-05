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
} from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';
import InfographicEjsEditor from '../../components/admin/InfographicEjsEditor';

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
      setSlides(res.data || []);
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

  const handleCreateSlide = async (e) => {
    e.preventDefault();
    if (!selectedFormId || !newSlideName.trim()) return;
    setIsCreating(true);
    try {
      const res = await api.createInfographicSlide(selectedFormId, {
        slide_name: newSlideName.trim(),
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

  const commitReorder = async (nextSlides) => {
    setSlides(nextSlides);
    try {
      const orderedIds = nextSlides.map((s) => s.id);
      const res = await api.reorderInfographicSlides(selectedFormId, orderedIds);
      setSlides(res.data || nextSlides);
      showToast('Urutan slide diperbarui', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal memperbarui urutan slide', 'error');
      loadSlides(selectedFormId);
    }
  };

  const moveSlide = (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= slides.length) return;
    const copy = [...slides];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIndex, 0, moved);
    commitReorder(copy);
  };

  const handleDropOnSlide = (targetId) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const fromIdx = slides.findIndex((s) => s.id === draggedId);
    const toIdx = slides.findIndex((s) => s.id === targetId);
    setDraggedId(null);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...slides];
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
      {selectedForm && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-slate-50/60">
            <div>
              <h2 className="text-sm font-black text-[#182168] uppercase tracking-wider flex items-center gap-2">
                <FileCode2 size={16} className="text-[#1A499A]" />
                Daftar Slide: {selectedForm.label}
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
            ) : slides.length === 0 ? (
              <div className="py-12 text-center border-2 border-dashed border-slate-200 rounded-2xl">
                <Layers size={32} className="mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-bold text-slate-600">
                  Belum ada template slide EJS untuk form ini
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Masukkan nama slide di atas lalu klik &quot;Tambah Slide&quot; untuk mulai mendesain.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {slides.map((slide, idx) => (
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
                        disabled={idx === slides.length - 1}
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

      <ConfirmModal
        isOpen={confirmDelete.isOpen}
        title="Hapus Slide Infografis?"
        message={`Slide "${confirmDelete.slide?.slide_name || ''}" akan dihapus permanen.`}
        onConfirm={executeDelete}
        onCancel={() => setConfirmDelete({ isOpen: false, slide: null })}
        confirmText="Hapus"
        type="danger"
      />
    </div>
  );
}
