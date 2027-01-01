import React, { useRef, useState } from 'react';
import { Button, fieldClass } from '@/components/form';
import { fileToImage } from '@/utils/siaranPersText';

/** Satu gambar: unggah, seret, atau tempel (Ctrl+V saat kotak terfokus). value: { data } | { path } | null. */
export default function GambarInput({ label, value, onChange, onError, withJudul = false }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const src = value?.data || value?.path;

  const ambil = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      onChange({ data: await fileToImage(file), judul: value?.judul || '' });
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#E6E7E8] bg-[#F5F7FA] p-3">
      <p className="mb-2 font-display text-xs font-semibold text-slate-600">{label}</p>
      <div tabIndex={0} role="group" aria-label={`${label}: tempel atau seret gambar`}
        onPaste={(e) => { const f = [...e.clipboardData.files][0]; if (f) { e.preventDefault(); ambil(f); } }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); ambil(e.dataTransfer.files[0]); }}
        className="flex h-32 items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-white outline-none focus:border-[#1A499A] focus:ring-2 focus:ring-[#1A499A]/15">
        {src
          ? <img src={src} alt={label} className="h-full w-full object-cover" />
          : <span className="px-3 text-center text-xs text-slate-500">{busy ? 'Memproses…' : 'Seret gambar ke sini, atau klik kotak ini lalu Ctrl+V'}</span>}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Button variant="secondary" size="sm" icon="fas fa-upload" loading={busy} onClick={() => inputRef.current?.click()}>{src ? 'Ganti' : 'Pilih gambar'}</Button>
        {src && <Button variant="ghost" size="sm" icon="fas fa-trash" onClick={() => onChange(null)}>Hapus</Button>}
      </div>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label={label}
        onChange={(e) => { ambil(e.target.files[0]); e.target.value = ''; }} />
      {withJudul && src && (
        <input value={value.judul || ''} maxLength={80} onChange={(e) => onChange({ ...value, judul: e.target.value })}
          className={`${fieldClass({ size: 'sm' })} mt-2`} placeholder="Keterangan, mis. Streamline 3000 ft" aria-label={`Keterangan ${label}`} />
      )}
    </div>
  );
}
