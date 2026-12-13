import React from 'react';
import Button from './Button';

/** Banner "sesi dipulihkan" + tombol Mulai Baru. Tampil bila restoredAt ada. */
export default function SessionBanner({ restoredAt, label, onReset }) {
  if (!restoredAt) return null;
  const jam = restoredAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const tgl = restoredAt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4 px-4 py-3 rounded-xl border border-[#4D99D3]/40 bg-[#4D99D3]/10">
      <div className="flex items-center gap-3 text-sm text-[#182168]">
        <i className="fas fa-history text-[#1A499A]" aria-hidden="true" />
        <span>
          <span className="font-display font-semibold">Sesi sebelumnya dipulihkan</span>
          {label ? <> · {label}</> : null}
          <span className="text-slate-600"> · draf {tgl}, {jam}</span>
        </span>
      </div>
      <Button variant="secondary" size="sm" icon="fas fa-eraser" onClick={onReset}>
        Mulai Baru
      </Button>
    </div>
  );
}
