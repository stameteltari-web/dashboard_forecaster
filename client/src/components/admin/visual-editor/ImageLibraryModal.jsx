import React, { useRef, useState } from 'react';
import { Trash2, Upload, X } from 'lucide-react';
import { Button } from '@/components/form';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';

/** Pustaka gambar: pilih atau unggah PNG/JPG/WEBP ≤ 4 MB. */
export default function ImageLibraryModal({ images, onChange, onPick, onClose }) {
  const { showToast } = useToast();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(null);

  const upload = async (file) => {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { showToast('Ukuran gambar maksimal 4 MB', 'error'); return; }
    setBusy(true);
    try {
      const res = await api.uploadInfographicLibraryImage(file);
      onChange([res.data, ...images]);
      showToast('Gambar diunggah', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal mengunggah gambar', 'error');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };
  const remove = async (name) => {
    setConfirming(null);
    try {
      await api.deleteInfographicImage(name);
      onChange(images.filter((i) => i.name !== name));
      showToast('Gambar dihapus', 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menghapus gambar', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-[#182168]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Pustaka gambar">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[#E6E7E8]">
          <h2 className="text-base font-semibold text-[#182168]">Pustaka gambar</h2>
          <div className="flex items-center gap-2">
            <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Unggah gambar" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            <Button size="sm" icon={Upload} loading={busy} onClick={() => inputRef.current.click()}>Unggah gambar</Button>
            <button type="button" onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"><X size={18} /></button>
          </div>
        </div>
        <div className="p-5 overflow-y-auto">
          {images.length === 0 ? <p className="py-10 text-center text-sm text-slate-600">Belum ada gambar. Unggah PNG, JPG, atau WEBP (maksimal 4 MB).</p> : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {images.map((img) => (
                <div key={img.name} className="rounded-xl border border-[#E6E7E8] overflow-hidden">
                  <button type="button" onClick={() => onPick(img.name)} aria-label={`Pakai ${img.name}`} className="block w-full h-32 bg-slate-100 hover:opacity-80"><img src={api.infographicImageUrl(img.name)} alt="" className="w-full h-full object-contain" /></button>
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                    {confirming === img.name ? (
                      <><span className="text-xs text-slate-600">Hapus?</span><span className="flex gap-2 text-xs font-semibold"><button type="button" className="text-[#DD101A]" onClick={() => remove(img.name)}>Ya</button><button type="button" className="text-slate-600" onClick={() => setConfirming(null)}>Batal</button></span></>
                    ) : (
                      <><span className="text-xs text-slate-600 truncate" title={img.name}>{img.name.replace(/-[0-9a-f]{8}(\.\w+)$/, '$1')}</span><button type="button" onClick={() => setConfirming(img.name)} aria-label={`Hapus ${img.name}`} className="p-1 text-slate-500 hover:text-[#DD101A]"><Trash2 size={13} /></button></>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
