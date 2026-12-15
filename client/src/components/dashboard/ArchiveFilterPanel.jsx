import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { Field, Button, fieldClass } from '@/components/form';
import { PRODUCT_FILTERS, QC_OPTIONS, DOC_STATUS_GROUPS } from './archiveUi';

export const EMPTY_ARCHIVE_FILTERS = {
  type: 'Semua',
  from: '',
  to: '',
  createdBy: '',
  editedBy: '',
  forecaster: '',
  qc: '',
  doc: '',
};

/** Panel filter lanjutan arsip. Perubahan baru berlaku setelah "Terapkan". */
export default function ArchiveFilterPanel({ value, users = [], forecasters = [], onApply, onReset, onClose }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }));
  const sel = fieldClass({ size: 'sm' });
  const invalidRange = draft.from && draft.to && draft.from > draft.to;

  return (
    <div
      role="dialog"
      aria-label="Filter lanjutan arsip"
      className="rounded-2xl border border-[#E6E7E8] bg-white p-4 shadow-lg"
    >
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-[#182168]">
          <SlidersHorizontal size={15} className="text-[#1A499A]" /> Filter Lanjutan
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          title="Tutup"
          aria-label="Tutup filter"
        >
          <X size={15} />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="Tanggal produksi dari" htmlFor="arc-from">
          <input id="arc-from" type="date" value={draft.from} onChange={set('from')} className={sel} />
        </Field>
        <Field
          label="Sampai"
          htmlFor="arc-to"
          error={invalidRange ? 'Tanggal akhir sebelum tanggal awal' : undefined}
        >
          <input id="arc-to" type="date" value={draft.to} onChange={set('to')} className={fieldClass({ size: 'sm', invalid: invalidRange })} />
        </Field>
        <Field label="Kategori produk" htmlFor="arc-type">
          <select id="arc-type" value={draft.type} onChange={set('type')} className={sel}>
            {PRODUCT_FILTERS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </Field>
        <Field label="Forecaster on duty" htmlFor="arc-fc">
          <select id="arc-fc" value={draft.forecaster} onChange={set('forecaster')} className={sel}>
            <option value="">Semua forecaster</option>
            {forecasters.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </Field>
        <Field label="Dibuat oleh" htmlFor="arc-created" hint="Akun yang pertama menyimpan">
          <select id="arc-created" value={draft.createdBy} onChange={set('createdBy')} className={sel}>
            <option value="">Semua akun</option>
            {users.map((u) => (
              <option key={u.id} value={String(u.id)}>{u.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Terakhir diedit oleh" htmlFor="arc-edited">
          <select id="arc-edited" value={draft.editedBy} onChange={set('editedBy')} className={sel}>
            <option value="">Semua akun</option>
            {users.map((u) => (
              <option key={u.id} value={String(u.id)}>{u.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Status QC" htmlFor="arc-qc" hint="Harian, Mingguan, Bandara, Nowcasting">
          <select id="arc-qc" value={draft.qc} onChange={set('qc')} className={sel}>
            <option value="">Semua status QC</option>
            {QC_OPTIONS.map((q) => (
              <option key={q} value={q}>{q}</option>
            ))}
          </select>
        </Field>
        <Field label="Status dokumen" htmlFor="arc-doc">
          <select id="arc-doc" value={draft.doc} onChange={set('doc')} className={sel}>
            <option value="">Semua status dokumen</option>
            {DOC_STATUS_GROUPS.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.options.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </Field>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
        <Button variant="ghost" size="sm" onClick={onReset}>
          Reset
        </Button>
        <Button size="sm" disabled={invalidRange} onClick={() => onApply(draft)}>
          Terapkan Filter
        </Button>
      </div>
    </div>
  );
}
