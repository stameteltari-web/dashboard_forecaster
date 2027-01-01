import React, { useEffect } from 'react';
import { Button } from '@/components/form';

/** Preview dokumen dari isian form. url = blob PDF; kosong = sedang dibuat. */
export default function PreviewPdfModal({ url, saving, canSave, onSave, onSaveDownload, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const off = !url || !canSave || saving;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#182168]/60 p-4" role="dialog" aria-modal="true" aria-label="Preview dokumen Siaran Pers">
      <div className="flex h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E7E8] px-4 py-2.5">
          <span className="font-display text-sm font-semibold text-[#182168]"><i className="fas fa-eye mr-2 text-[#1A499A]" aria-hidden="true" />Preview dokumen, belum disimpan</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="success" size="sm" icon="fas fa-file-download" loading={saving} disabled={off} onClick={onSaveDownload}>Simpan &amp; Unduh PDF</Button>
            <Button variant="primary" size="sm" icon="fas fa-save" disabled={off} onClick={onSave}>Simpan</Button>
            <Button variant="ghost" size="sm" icon="fas fa-times" onClick={onClose}>Batal</Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 bg-[#F5F7FA]">
          {url
            ? <iframe src={url} title="Preview PDF Siaran Pers" className="h-full w-full border-0" />
            : <div className="flex h-full items-center justify-center text-sm text-slate-600"><i className="fas fa-spinner fa-spin mr-2" aria-hidden="true" /> Membuat preview…</div>}
        </div>
      </div>
    </div>
  );
}
