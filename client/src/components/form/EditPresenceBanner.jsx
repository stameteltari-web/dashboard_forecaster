import React from 'react';
import Button from './Button';

const jam = (iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
const nama = (p) => (p.self ? 'akun Anda di tab atau komputer lain' : p.name);

/**
 * Peringatan bila tanggal/jam yang sama sedang diedit atau baru disimpan orang lain (useEditPresence).
 * onReload: muat data terbaru; reloadLabel & savedNote menyesuaikan jenis form.
 */
export default function EditPresenceBanner({ presence, onReload, reloadLabel = 'Muat data terbaru', savedNote = 'Isian Anda belum memuat perubahan itu, dan menyimpan akan menimpanya.' }) {
  const { others, saved, dismissSaved } = presence;
  if (!others.length && !saved) return null;
  return (
    <div role="status" className="mb-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-ink">
      {others.length > 0 && (
        <p className="flex items-start gap-3">
          <i className="fas fa-user-edit mt-0.5 text-amber-700" aria-hidden="true" />
          <span>
            <b className="font-display font-semibold">Sedang diedit</b> oleh {others.map((o) => `${nama(o)} (sejak ${jam(o.since)})`).join(', ')}
            {others[0].label ? ` · ${others[0].label}` : ''}. Koordinasikan dulu supaya isian tidak saling menimpa.
          </span>
        </p>
      )}
      {saved && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex min-w-0 items-start gap-3">
            <i className="fas fa-save mt-0.5 text-amber-700" aria-hidden="true" />
            <span><b className="font-display font-semibold">Baru disimpan</b> oleh {nama(saved)}, {jam(saved.at)}. {savedNote}</span>
          </p>
          <span className="flex flex-wrap gap-2">
            {onReload && <Button variant="secondary" size="sm" icon="fas fa-sync" onClick={() => { dismissSaved(); onReload(); }}>{reloadLabel}</Button>}
            <Button variant="ghost" size="sm" onClick={dismissSaved}>{onReload ? 'Tetap pakai isian saya' : 'Tutup'}</Button>
          </span>
        </div>
      )}
    </div>
  );
}
