import React, { useState, useRef } from 'react';
import { X, Download, Archive, Sparkles, ImagePlus, CheckCircle2, RefreshCw, SkipForward } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';

/**
 * Panel upload manual gambar fenomena (slide Dinamika) bila gambar dari konfigurasi
 * kosong atau gagal diambil. Ditampilkan sebelum preview/unduh infografis.
 */
function MissingImagesPanel({ items, productType, tglId, onRerender, onSkip }) {
  const { showToast } = useToast();
  const [files, setFiles] = useState({});
  const [uploaded, setUploaded] = useState({});
  const [busy, setBusy] = useState('');

  const handleUpload = async (item) => {
    const file = files[item.id];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran gambar maksimal 2 MB', 'error');
      return;
    }
    setBusy(item.id);
    try {
      await api.uploadInfographicImage({ type: productType, tglId, phenomenonId: item.id, file });
      setUploaded((prev) => ({ ...prev, [item.id]: true }));
      showToast(`Gambar ${item.label} berhasil diunggah`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengunggah gambar', 'error');
    } finally {
      setBusy('');
    }
  };

  const uploadedCount = Object.keys(uploaded).length;

  return (
    <div className="w-full max-w-2xl bg-white rounded-2xl border border-amber-200 shadow-sm p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
          <ImagePlus size={18} className="text-amber-600" />
        </div>
        <div>
          <h4 className="text-sm font-black text-[#182168]">Gambar fenomena belum tersedia</h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Dinamika atmosfer menyebut fenomena berikut, tetapi gambarnya kosong atau gagal diambil.
            Unggah gambar (PNG/JPG/WEBP, maks. 2 MB) lalu buat ulang infografis, atau lanjut tanpa gambar.
          </p>
        </div>
      </div>

      <ul className="space-y-3">
        {items.map((item) => (
          <li key={item.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-[#1A499A]">{item.label}</span>
              {uploaded[item.id] ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                  <CheckCircle2 size={13} /> Terunggah
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-amber-700">{item.reason}</span>
              )}
            </div>
            {item.pointText && (
              <p className="text-[11px] text-slate-500 line-clamp-2">&ldquo;{item.pointText}&rdquo;</p>
            )}
            <div className="flex items-center gap-2">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setFiles((prev) => ({ ...prev, [item.id]: e.target.files?.[0] || null }))}
                className="flex-1 text-[11px] text-slate-600 file:mr-2 file:px-3 file:py-1 file:rounded-lg file:border-0 file:bg-[#1A499A]/10 file:text-[#1A499A] file:font-bold"
              />
              <button
                type="button"
                disabled={!files[item.id] || busy === item.id}
                onClick={() => handleUpload(item)}
                className="px-3 py-1.5 rounded-lg bg-[#1A499A] text-white text-[11px] font-bold disabled:opacity-40"
              >
                {busy === item.id ? 'Mengunggah...' : 'Unggah'}
              </button>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onSkip}
          className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50"
        >
          <SkipForward size={13} /> Lanjut tanpa gambar
        </button>
        <button
          type="button"
          disabled={uploadedCount === 0}
          onClick={onRerender}
          className="px-3 py-2 rounded-xl bg-[#60A945] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
        >
          <RefreshCw size={13} /> Buat Infografis
        </button>
      </div>
    </div>
  );
}

function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = fileName;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ArchiveInfographicModal({
  isOpen,
  onClose,
  title,
  slides = [],
  loading,
  missingImages = [],
  productType,
  tglId,
  recordId,
  onRerender,
  // previewOnly: slide dari isian form yang belum disimpan → unduh PNG/ZIP disembunyikan.
  previewOnly = false,
  // primaryAction: { label, onClick, busy, busyLabel, icon, tone } — mis. Simpan (Bandara) atau Kirim (sosmed).
  primaryAction = null,
  // secondaryAction: bentuk sama dengan primaryAction, tampil sebelum primaryAction (mis. Unduh & Simpan Bandara).
  secondaryAction = null,
  subtitle = 'Resolusi 1080×1350px',
  // Grup infografis aktif [{ id, name, kind }]; pemilih tampil bila > 1. groupId = grup yang sedang tampil.
  groups = [],
  groupId = null,
  onGroupChange = null,
  // Mode warna slide ('biru' | 'putih'); toggle tampil bila ada slide yang mendukung (themeSupported).
  // Pilihan ikut ke Unduh PNG/ZIP dan ke kirim sosmed (diatur pemanggil).
  theme = 'biru',
  themeSupported = false,
  onThemeChange = null,
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [skippedKey, setSkippedKey] = useState('');
  const iframeRef = useRef(null);
  const { showToast } = useToast();

  if (!isOpen) return null;

  const currentSlide = slides[activeIdx] || slides[0];
  const missingKey = missingImages.map((m) => m.id).join(',');
  const showMissingPanel = !loading && missingImages.length > 0 && skippedKey !== `${title}|${missingKey}`;

  // PNG dirender di server dengan Chromium (sama dengan preview). html2canvas tidak dipakai lagi karena
  // menggambar ulang teks sendiri (letter-spacing, justify, shadow, baseline) sehingga hasilnya berbeda.
  const handleDownloadPng = async () => {
    if (!currentSlide) return;
    setDownloading(true);
    try {
      const { blob, fileName } = await api.downloadInfographicPng({
        type: productType,
        tglId,
        recordId,
        slideId: currentSlide.id,
        groupId: groupId || undefined,
        theme,
      });
      saveBlob(blob, fileName);
    } catch (err) {
      showToast(err.message || 'Gagal mengekspor PNG', 'error');
    } finally {
      setDownloading(false);
    }
  };

  // Semua slide (yang tidak kosong) dirender di server lalu dikemas ZIP.
  const handleDownloadAll = async () => {
    setDownloadingAll(true);
    try {
      const { blob, fileName } = await api.downloadInfographicZip({ type: productType, tglId, recordId, groupId: groupId || undefined, theme });
      saveBlob(blob, fileName);
    } catch (err) {
      showToast(err.message || 'Gagal mengunduh semua slide', 'error');
    } finally {
      setDownloadingAll(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className={`bg-white rounded-3xl shadow-2xl ${secondaryAction ? 'max-w-5xl' : 'max-w-4xl'} w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200`}>
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-[#182168] text-white">
          <div className="flex items-center gap-2.5">
            <Sparkles size={16} className="text-[#FAC016]" />
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider">Infografis EJS — {title}</h3>
              <p className="text-[10px] text-white/70">{subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {secondaryAction && currentSlide && !showMissingPanel && (
              <button
                type="button"
                disabled={secondaryAction.busy || secondaryAction.disabled || primaryAction?.busy}
                onClick={secondaryAction.onClick}
                className="px-3 py-1.5 rounded-lg bg-[#60A945] hover:bg-[#4e8f37] text-white text-xs font-semibold font-display flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                {secondaryAction.icon}
                {secondaryAction.busy ? (secondaryAction.busyLabel || 'Memproses...') : secondaryAction.label}
              </button>
            )}
            {primaryAction && currentSlide && !showMissingPanel && (
              <button
                type="button"
                disabled={primaryAction.busy || primaryAction.disabled}
                onClick={primaryAction.onClick}
                className={`px-3.5 py-1.5 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 ${
                  primaryAction.tone === 'send' ? 'bg-[#F36821] hover:bg-orange-600' : 'bg-[#1A499A] hover:bg-[#182168] ring-1 ring-white/30'
                }`}
              >
                {primaryAction.icon}
                {primaryAction.busy ? (primaryAction.busyLabel || 'Memproses...') : primaryAction.label}
              </button>
            )}
            {!previewOnly && currentSlide && !showMissingPanel && (
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadPng}
                className="px-3 py-1.5 rounded-xl bg-[#60A945] hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Download size={13} /> {downloading ? 'Mengekspor...' : 'Unduh PNG'}
              </button>
            )}
            {!previewOnly && slides.length > 1 && !showMissingPanel && (
              <button
                type="button"
                disabled={downloadingAll}
                onClick={handleDownloadAll}
                title="Unduh semua slide dalam satu file ZIP"
                className="px-3 py-1.5 rounded-xl bg-[#FAC016] hover:bg-amber-400 text-[#182168] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Archive size={13} /> {downloadingAll ? 'Menyiapkan ZIP...' : `Unduh Semua (${slides.length})`}
              </button>
            )}
            {secondaryAction ? (
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg hover:bg-white/10 text-white/90 hover:text-white text-xs font-semibold font-display flex items-center gap-1.5"
              >
                <X size={14} /> Batal
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white/80 hover:text-white"
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        {/* Pemilih grup (bila lebih dari 1 grup aktif) + toggle mode warna (bila slide mendukung) */}
        {((groups.length > 1 && onGroupChange) || (themeSupported && onThemeChange)) && (
          <div className="px-5 py-2.5 border-b border-slate-100 bg-white flex flex-wrap items-center gap-1.5">
            {groups.length > 1 && onGroupChange && (
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 mr-1">Grup infografis:</span>
            )}
            {groups.length > 1 && onGroupChange && groups.map((g) => (
              <button
                key={g.id}
                type="button"
                disabled={loading}
                onClick={() => {
                  if (g.id === groupId) return;
                  setActiveIdx(0);
                  onGroupChange(g.id);
                }}
                aria-pressed={g.id === groupId}
                className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 transition disabled:opacity-60 ${
                  g.id === groupId
                    ? 'bg-[#182168] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {g.kind === 'event' && <Sparkles size={11} className={g.id === groupId ? 'text-[#FAC016]' : 'text-amber-500'} />}
                {g.name}
              </button>
            ))}
            {themeSupported && onThemeChange && (
              <div className="ml-auto flex items-center gap-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 mr-1">Warna:</span>
                <div role="radiogroup" aria-label="Mode warna infografis" className="inline-flex p-0.5 rounded-full bg-slate-100 border border-slate-200">
                  {[
                    { id: 'biru', label: 'Biru', dot: 'bg-[#1A499A]' },
                    { id: 'putih', label: 'Putih', dot: 'bg-white ring-1 ring-slate-300' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={theme === t.id}
                      disabled={loading}
                      onClick={() => theme !== t.id && onThemeChange(t.id)}
                      className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-60 ${
                        theme === t.id ? 'bg-[#182168] text-white shadow-sm' : 'text-slate-600 hover:bg-white'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${t.dot}`} />
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Slide Tabs */}
        {slides.length > 1 && !showMissingPanel && (
          <div className="px-5 py-2.5 border-b border-slate-100 bg-slate-50 flex flex-wrap gap-1.5">
            {slides.map((s, idx) => (
              <button
                key={s.id || idx}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  activeIdx === idx
                    ? 'bg-[#1A499A] text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {s.slideName || `Slide ${idx + 1}`}
              </button>
            ))}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-auto p-5 bg-slate-100 flex items-center justify-center">
          {loading ? (
            <div className="py-20 text-xs font-bold text-slate-500">Merender Infografis EJS...</div>
          ) : showMissingPanel ? (
            <MissingImagesPanel
              key={missingKey}
              items={missingImages}
              productType={productType}
              tglId={tglId}
              onRerender={() => {
                setActiveIdx(0);
                onRerender?.();
              }}
              onSkip={() => setSkippedKey(`${title}|${missingKey}`)}
            />
          ) : !currentSlide ? (
            <div className="py-20 text-xs font-bold text-slate-400">
              Belum ada slide Infografis EJS aktif untuk produk ini.
            </div>
          ) : (
            <div
              className="bg-white rounded-2xl shadow-lg overflow-hidden border border-slate-200"
              style={{ width: 432, height: 540 }}
            >
              <iframe
                ref={iframeRef}
                title="Archive Infographic Preview"
                srcDoc={currentSlide.html}
                style={{
                  width: 1080,
                  height: 1350,
                  transform: 'scale(0.4)',
                  transformOrigin: 'top left',
                  border: 'none',
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
