import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Trash2, Save, Eye, Power, Sparkles } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';

const OVERLAY_OPTIONS = [
  { value: '#1A499A', label: 'Royal Blue' },
  { value: '#182168', label: 'Deep Navy' },
  { value: '#FFFFFF', label: 'Putih' },
  { value: '#000000', label: 'Hitam' },
];
const MAX_BYTES = 4 * 1024 * 1024;
const ACCEPT = 'image/png,image/jpeg,image/webp';

/**
 * Panel grup event: grup dasar, latar utama, latar per halaman, lapisan warna, aktif/nonaktif, preview.
 * Grup event tidak punya halaman sendiri — halaman grup dasar dirender dengan latar event.
 */
export default function InfographicEventPanel({ group, groups, slides, onGroupsChange }) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState('');
  const [overlay, setOverlay] = useState(group.background?.overlay || { color: '#1A499A', opacity: 0.35 });
  const [previewSlideId, setPreviewSlideId] = useState(null);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewError, setPreviewError] = useState('');
  const [version, setVersion] = useState(() => Date.now());
  const fileRef = useRef(null);
  const uploadTarget = useRef(null);

  const normalGroups = groups.filter((g) => g.kind === 'normal');
  const baseSlides = useMemo(
    () => slides.filter((s) => s.group_id === group.baseGroupId),
    [slides, group.baseGroupId]
  );
  const activeBaseSlides = useMemo(() => baseSlides.filter((s) => s.is_active), [baseSlides]);
  const bg = group.background || { default: null, slides: {} };
  const hasAnyBg = Boolean(bg.default) || Object.keys(bg.slides || {}).length > 0;

  useEffect(() => {
    setOverlay(group.background?.overlay || { color: '#1A499A', opacity: 0.35 });
  }, [group.id, group.background?.overlay]);

  useEffect(() => {
    setPreviewSlideId((prev) => (activeBaseSlides.some((s) => s.id === prev) ? prev : activeBaseSlides[0]?.id || null));
  }, [group.id, activeBaseSlides]);

  const overlayDirty = overlay.color !== group.background?.overlay?.color
    || Number(overlay.opacity) !== Number(group.background?.overlay?.opacity);

  const run = async (key, fn, okMessage) => {
    setBusy(key);
    try {
      const res = await fn();
      if (res?.data) onGroupsChange(res.data);
      if (okMessage) showToast(okMessage, 'success');
      setVersion(Date.now());
      return true;
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan grup event', 'error');
      return false;
    } finally {
      setBusy('');
    }
  };

  const pickFile = (slideId) => {
    uploadTarget.current = slideId || null;
    fileRef.current?.click();
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
      showToast('Format gambar harus PNG, JPG, atau WEBP.', 'error');
      return;
    }
    if (file.size > MAX_BYTES) {
      showToast('Ukuran gambar latar maksimal 4 MB.', 'error');
      return;
    }
    const slideId = uploadTarget.current;
    await run(
      `upload-${slideId || 'default'}`,
      () => api.uploadInfographicGroupBackground(group.id, { file, slideId }),
      slideId ? 'Latar khusus halaman tersimpan' : 'Latar utama tersimpan'
    );
  };

  const renderPreview = async () => {
    const slide = activeBaseSlides.find((s) => s.id === previewSlideId);
    if (!slide) return;
    setBusy('preview');
    setPreviewError('');
    try {
      const res = await api.previewInfographicEjs({
        ejsContent: slide.ejs_content,
        dummyData: slide.dummy_data_json || {},
        formId: group.formId,
        eventGroupId: group.id,
        slideId: slide.id,
      });
      if (res.ok) setPreviewHtml(res.html);
      else {
        setPreviewHtml('');
        setPreviewError(res.error?.message || 'Gagal merender preview.');
      }
    } catch (err) {
      setPreviewError(err.message || 'Gagal merender preview.');
    } finally {
      setBusy('');
    }
  };

  const Thumb = ({ slideId }) => (
    <img
      src={api.infographicGroupBackgroundUrl(group.id, slideId, version)}
      alt="Latar"
      className="w-full h-full object-cover"
    />
  );

  return (
    <div className="space-y-5">
      <input ref={fileRef} type="file" accept={ACCEPT} className="hidden" onChange={handleFile} />

      {/* Status & grup dasar */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-4">
          <p className="text-[11px] font-black uppercase tracking-widest text-slate-500">Status event</p>
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              {group.isActive
                ? 'Aktif — bisa dipilih saat preview, unduh, dan kirim sosmed.'
                : group.eventEnabled
                  ? 'Dinyalakan, tetapi grup dasar belum punya halaman aktif.'
                  : 'Nonaktif — tidak muncul di pilihan grup.'}
            </p>
            <button
              type="button"
              disabled={busy === 'toggle' || (!group.eventEnabled && !hasAnyBg)}
              title={!hasAnyBg ? 'Unggah latar utama dulu' : ''}
              onClick={() => run('toggle', () => api.updateInfographicGroup(group.id, { eventEnabled: !group.eventEnabled }),
                group.eventEnabled ? 'Event dinonaktifkan' : 'Event diaktifkan')}
              className={`inline-flex shrink-0 items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-black uppercase tracking-wider disabled:opacity-50 ${
                group.eventEnabled ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Power size={13} /> {group.eventEnabled ? 'Aktif' : 'Nonaktif'}
            </button>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 p-4">
          <label className="text-[11px] font-black uppercase tracking-widest text-slate-500" htmlFor={`base-${group.id}`}>
            Grup dasar (isi halaman)
          </label>
          <select
            id={`base-${group.id}`}
            value={group.baseGroupId || ''}
            disabled={busy === 'base'}
            onChange={(e) => run('base', () => api.updateInfographicGroup(group.id, { baseGroupId: Number(e.target.value) }), 'Grup dasar diperbarui')}
            className="mt-2 w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-[#1A499A]"
          >
            {!group.baseGroupId && <option value="">— pilih grup —</option>}
            {normalGroups.map((g) => (
              <option key={g.id} value={g.id}>{g.name} ({g.activeCount}/{g.slideCount} aktif)</option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] text-slate-400">Halaman aktif grup dasar dipakai apa adanya; hanya latar yang diganti.</p>
        </div>
      </div>

      {/* Latar utama & lapisan */}
      <div className="rounded-xl border border-slate-200 p-4">
        <p className="text-[11px] font-black uppercase tracking-widest text-slate-500">Latar utama (semua halaman)</p>
        <div className="mt-3 flex flex-col sm:flex-row gap-4">
          <div className="w-32 aspect-[4/5] rounded-lg border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
            {bg.default ? <Thumb /> : <span className="text-[11px] text-slate-400 text-center px-2">Belum ada latar</span>}
          </div>
          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => pickFile(null)}
                disabled={busy.startsWith('upload')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1A499A] hover:bg-[#182168] text-white text-xs font-bold disabled:opacity-60"
              >
                <ImagePlus size={13} /> {busy === 'upload-default' ? 'Mengunggah...' : bg.default ? 'Ganti latar' : 'Unggah latar'}
              </button>
              {bg.default && (
                <button
                  type="button"
                  onClick={() => run('del-default', () => api.deleteInfographicGroupBackground(group.id), 'Latar utama dihapus')}
                  disabled={busy === 'del-default'}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold"
                >
                  <Trash2 size={13} /> Hapus
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-400">PNG/JPG/WEBP maks. 4 MB, sebaiknya 1080×1350 px (4:5). Gambar dipasang memenuhi bidang (cover).</p>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500" htmlFor={`ov-c-${group.id}`}>Lapisan warna</label>
                <select
                  id={`ov-c-${group.id}`}
                  value={overlay.color}
                  onChange={(e) => setOverlay((o) => ({ ...o, color: e.target.value }))}
                  className="mt-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-[#1A499A]"
                >
                  {OVERLAY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div className="min-w-[180px]">
                <label className="block text-[11px] font-bold text-slate-500" htmlFor={`ov-o-${group.id}`}>
                  Opacity lapisan: {Math.round(Number(overlay.opacity) * 100)}%
                </label>
                <input
                  id={`ov-o-${group.id}`}
                  type="range"
                  min="0"
                  max="0.9"
                  step="0.05"
                  value={overlay.opacity}
                  onChange={(e) => setOverlay((o) => ({ ...o, opacity: Number(e.target.value) }))}
                  className="mt-2 w-full accent-[#1A499A]"
                />
              </div>
              <button
                type="button"
                disabled={!overlayDirty || busy === 'overlay'}
                onClick={() => run('overlay', () => api.updateInfographicGroup(group.id, { overlay }), 'Lapisan warna disimpan')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-white text-xs font-bold disabled:opacity-40"
              >
                <Save size={13} /> Simpan lapisan
              </button>
            </div>
            <p className="text-[11px] text-slate-400">Lapisan menjaga teks tetap terbaca: slide biru (teks putih) cocok dengan Royal Blue/Deep Navy, slide putih (teks gelap) dengan Putih.</p>
          </div>
        </div>
      </div>

      {/* Latar per halaman */}
      <div className="rounded-xl border border-slate-200 p-4">
        <p className="text-[11px] font-black uppercase tracking-widest text-slate-500">Latar per halaman (opsional)</p>
        {baseSlides.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">Grup dasar belum punya halaman.</p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {baseSlides.map((s) => {
              const custom = Boolean(bg.slides?.[String(s.id)]);
              return (
                <div key={s.id} className="flex items-center gap-3 py-2">
                  <div className="w-10 aspect-[4/5] rounded border border-slate-200 bg-slate-50 overflow-hidden shrink-0">
                    {custom ? <Thumb slideId={s.id} /> : bg.default ? <Thumb /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-xs font-bold truncate ${s.is_active ? 'text-slate-800' : 'text-slate-400'}`}>
                      {s.slide_order}. {s.slide_name}{!s.is_active && ' (nonaktif)'}
                    </p>
                    <p className="text-[11px] text-slate-400">{custom ? 'Latar khusus' : 'Memakai latar utama'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => pickFile(s.id)}
                    disabled={busy.startsWith('upload')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-bold"
                  >
                    {busy === `upload-${s.id}` ? 'Mengunggah...' : custom ? 'Ganti' : 'Unggah khusus'}
                  </button>
                  {custom && (
                    <button
                      type="button"
                      onClick={() => run(`del-${s.id}`, () => api.deleteInfographicGroupBackground(group.id, s.id), 'Kembali memakai latar utama')}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-bold"
                    >
                      Pakai latar utama
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Preview */}
      <div className="rounded-xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[11px] font-black uppercase tracking-widest text-slate-500 mr-auto flex items-center gap-1.5">
            <Sparkles size={13} /> Preview (data dummy halaman)
          </p>
          <select
            value={previewSlideId || ''}
            onChange={(e) => setPreviewSlideId(Number(e.target.value))}
            disabled={!activeBaseSlides.length}
            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-[#1A499A]"
          >
            {!activeBaseSlides.length && <option value="">Tidak ada halaman aktif</option>}
            {activeBaseSlides.map((s) => <option key={s.id} value={s.id}>{s.slide_order}. {s.slide_name}</option>)}
          </select>
          <button
            type="button"
            onClick={renderPreview}
            disabled={!previewSlideId || busy === 'preview'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50"
          >
            <Eye size={13} /> {busy === 'preview' ? 'Merender...' : 'Tampilkan'}
          </button>
        </div>
        {overlayDirty && <p className="mt-2 text-[11px] text-amber-600">Simpan lapisan dulu agar preview memakai pengaturan terbaru.</p>}
        {previewError && <p className="mt-3 text-xs text-red-600">{previewError}</p>}
        {previewHtml && (
          <div className="mt-3 mx-auto overflow-hidden rounded-lg border border-slate-200 bg-slate-100" style={{ width: 324, height: 405 }}>
            <iframe
              title="Preview grup event"
              srcDoc={previewHtml}
              sandbox="allow-same-origin"
              style={{ width: 1080, height: 1350, border: 0, transform: 'scale(0.3)', transformOrigin: '0 0' }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
