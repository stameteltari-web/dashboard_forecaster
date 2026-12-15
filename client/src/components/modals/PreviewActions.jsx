import React from 'react';
import { Button } from '../form';

/**
 * Header modal Preview & Unduh (Harian, Mingguan): judul + aksi ringkas.
 * Kirim Preview masih nonaktif (tujuan kirim belum diputuskan pemilik project).
 */
export default function PreviewActions({ title, loading, hasImage, onDownload, onSave, onClose }) {
  const busy = loading || !hasImage;

  const handleDownloadOnly = async () => {
    await onDownload();
    onClose();
  };

  const handleSaveOnly = () => {
    onClose();
    onSave?.();
  };

  const handleDownloadAndSave = async () => {
    await onDownload();
    onClose();
    onSave?.();
  };

  return (
    <div className="px-4 py-2.5 bg-white border-b border-[#E6E7E8] flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 text-[#182168] min-w-0">
        <i className="fas fa-eye text-[#1A499A]" aria-hidden="true" />
        <span className="font-display text-sm font-semibold truncate">{title}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          icon="fas fa-paper-plane"
          disabled
          title="Fitur kirim preview akan segera tersedia"
        >
          Kirim Preview
        </Button>
        <Button variant="success" size="sm" icon="fas fa-file-download" onClick={handleDownloadAndSave} disabled={busy || !onSave}>
          Unduh &amp; Simpan
        </Button>
        <Button variant="primary" size="sm" icon="fas fa-save" onClick={handleSaveOnly} disabled={!onSave}>
          Simpan
        </Button>
        <Button variant="secondary" size="sm" icon="fas fa-download" onClick={handleDownloadOnly} disabled={busy}>
          Unduh
        </Button>
        <Button variant="ghost" size="sm" icon="fas fa-times" onClick={onClose}>
          Batal
        </Button>
      </div>
    </div>
  );
}
