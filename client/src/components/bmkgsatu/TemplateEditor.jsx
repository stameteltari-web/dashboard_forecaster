import React, { useEffect, useId, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { Button, fieldClass, LABEL_CLASS } from '@/components/form';
import {
  ARAH, GENUS, LEVELS, OKTAS, PAST_WEATHER, SKY, SUDUT, TANAH, codeOptions, emptyLayer, skyLocksClouds, toData, toForm,
} from '@/utils/bmkgsatuSinoptik';

const INPUT = fieldClass({ size: 'sm' });

function Labeled({ label, className = '', children }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className={LABEL_CLASS}>{label}</label>
      {React.cloneElement(children, { id })}
    </div>
  );
}

/** Nilai lama yang tidak ada di pilihan tetap ditampilkan, supaya tidak hilang diam-diam saat disimpan. */
function Select({ value, onChange, options, empty = '–', ...rest }) {
  const known = !value || options.some(([v]) => v === value);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={INPUT} {...rest}>
      <option value="">{empty}</option>
      {!known && <option value={value}>{value}</option>}
      {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
    </select>
  );
}

const TextInput = ({ onChange, ...rest }) => <input {...rest} onChange={(e) => onChange(e.target.value)} className={INPUT} />;

function Section({ label, on, onToggle, children }) {
  return (
    <section className="min-w-0 rounded-xl border border-line bg-surface p-3.5">
      <label className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
        <input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} /> {label}
      </label>
      {on && <div className="mt-3 space-y-3">{children}</div>}
    </section>
  );
}

function CloudSection({ level, form, onChange }) {
  const patch = (p) => onChange({ ...form, ...p });
  const patchLayer = (i, p) => patch({ layers: form.layers.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const allowed = level.types[form.code] || '';
  const setCode = (code) => {
    const types = level.types[code] || '';
    // Kode dengan satu jenis saja langsung terisi; jenis yang tidak diizinkan kode baru dikosongkan.
    patch({ code, layers: form.layers.map((l) => ({ ...l, jenis: types.includes(l.jenis) && l.jenis ? l.jenis : (types.length === 1 ? types : '') })) });
  };
  const types = [...allowed].map((t) => [t, GENUS[t]]);
  const hasPeak = level.peak.includes(form.code);

  return (
    <Section label={level.label} on={form.on} onToggle={(on) => patch({ on })}>
      <Labeled label={level.code}><Select value={form.code} onChange={setCode} options={codeOptions(level)} empty={`Pilih ${level.code}`} /></Labeled>
      {allowed && (
        <>
          <Labeled label={`N${level.code} (jumlah semua lapisan)`}><Select value={form.total} onChange={(total) => patch({ total })} options={OKTAS} empty="Diisi petugas" /></Labeled>
          {form.layers.map((l, i) => (
            <fieldset key={i} className="border-t border-line pt-2.5">
              <div className="mb-2 flex items-center justify-between">
                <legend className="text-[13px] font-semibold text-slate-600">Lapisan {i + 1}</legend>
                {form.layers.length > 1 && (
                  <button type="button" aria-label={`Hapus ${level.label.toLowerCase()} lapisan ${i + 1}`} onClick={() => patch({ layers: form.layers.filter((_, j) => j !== i) })} className="rounded p-1 text-slate-500 hover:bg-sunken"><Trash2 size={14} /></button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Labeled label="Jenis"><Select value={l.jenis} onChange={(jenis) => patchLayer(i, { jenis })} options={types} empty="Pilih" /></Labeled>
                <Labeled label="Jumlah"><Select value={l.jumlah} onChange={(jumlah) => patchLayer(i, { jumlah })} options={OKTAS} /></Labeled>
                <Labeled label="Tinggi dasar (m)"><TextInput inputMode="numeric" maxLength={5} value={l.dasar} onChange={(dasar) => patchLayer(i, { dasar })} /></Labeled>
                <Labeled label="Arah gerak"><Select value={l.arah} onChange={(arah) => patchLayer(i, { arah })} options={ARAH} /></Labeled>
                {hasPeak && i < 2 && (
                  <>
                    <Labeled label="Tinggi puncak (m)"><TextInput inputMode="numeric" maxLength={5} value={l.puncak} onChange={(puncak) => patchLayer(i, { puncak })} /></Labeled>
                    <Labeled label="Sudut elevasi"><Select value={l.sudut} onChange={(sudut) => patchLayer(i, { sudut })} options={SUDUT} /></Labeled>
                    <Labeled label="Arah sebenarnya" className="col-span-2"><Select value={l.da} onChange={(da) => patchLayer(i, { da })} options={ARAH} /></Labeled>
                  </>
                )}
              </div>
            </fieldset>
          ))}
          {form.layers.length < level.layers && (
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => patch({ layers: [...form.layers, { ...emptyLayer(), jenis: allowed.length === 1 ? allowed : '' }] })}>Tambah lapisan</Button>
          )}
        </>
      )}
    </Section>
  );
}

/** Editor isi template. draft: { id?, name?, shared?, data } ; tanpa id = template baru. */
export default function TemplateEditor({ draft, isAdmin, onSave, onClose }) {
  const dialogRef = useRef(null);
  const [name, setName] = useState(draft.name || '');
  const [shared, setShared] = useState(false);
  const [form, setForm] = useState(() => toForm(draft.data));
  const [initial] = useState(() => JSON.stringify([draft.name || '', toForm(draft.data)]));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const titleId = useId();

  useEffect(() => { dialogRef.current.showModal(); }, []); // <dialog>: fokus terkurung dan tampil di atas iframe

  const dirty = JSON.stringify([name, form]) !== initial;
  const close = () => { if (!dirty || window.confirm('Tutup tanpa menyimpan perubahan?')) onClose(); };
  const patch = (part, p) => setForm((f) => ({ ...f, [part]: { ...f[part], ...p } }));
  const locked = form.langit.on && skyLocksClouds(form.langit.n);

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setError('Isi nama template.');
    const result = toData(form);
    if (result.error) return setError(result.error);
    setBusy(true);
    setError('');
    try {
      await onSave({ ...(draft.id ? { id: draft.id } : { shared }), name: name.trim(), data: result.data });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
    return undefined;
  };

  return (
    <dialog
      ref={dialogRef} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); close(); }}
      className="m-auto w-[min(1080px,calc(100vw-24px))] max-h-[calc(100dvh-24px)] max-w-none overflow-hidden rounded-2xl border border-line bg-sunken p-0 text-slate-700 shadow-2xl backdrop:bg-slate-950/60"
    >
      <form onSubmit={submit} className="flex max-h-[calc(100dvh-26px)] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3">
          <h2 id={titleId} className="font-display text-base font-semibold text-ink">{draft.id ? `Ubah template${draft.shared ? ' bersama' : ''}` : 'Template baru'}</h2>
          <button type="button" aria-label="Tutup" onClick={close} className="rounded-lg p-1.5 text-slate-600 hover:bg-sunken"><X size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 custom-scrollbar">
          <div className="flex flex-wrap items-end gap-x-5 gap-y-2">
            <Labeled label="Nama template" className="min-w-60 flex-1"><TextInput autoFocus maxLength={60} placeholder="mis. Cb sore, hujan ringan" value={name} onChange={setName} /></Labeled>
            {!draft.id && isAdmin && (
              <label className="flex items-center gap-2 pb-2 text-[13px]"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} /> Template bersama untuk semua akun</label>
            )}
          </div>
          <p className="text-[13px]">Hanya bagian yang dicentang yang diisikan. Kolom kosong di dalamnya dikosongkan di formulir, untuk diisi petugas.</p>
          <div className="grid items-start gap-3 lg:grid-cols-3">
            <Section label="Tutupan langit" on={form.langit.on} onToggle={(on) => patch('langit', { on })}>
              <Labeled label="N"><Select value={form.langit.n} onChange={(n) => patch('langit', { n })} options={SKY} empty="Pilih N" /></Labeled>
            </Section>
            <Section label="Cuaca" on={form.cuaca.on} onToggle={(on) => patch('cuaca', { on })}>
              <div className="grid grid-cols-3 gap-2.5">
                <Labeled label="ww"><TextInput inputMode="numeric" maxLength={2} placeholder="00–99" value={form.cuaca.ww} onChange={(ww) => patch('cuaca', { ww })} /></Labeled>
                <Labeled label="W1"><Select value={form.cuaca.w1} onChange={(w1) => patch('cuaca', { w1 })} options={PAST_WEATHER} /></Labeled>
                <Labeled label="W2"><Select value={form.cuaca.w2} onChange={(w2) => patch('cuaca', { w2 })} options={PAST_WEATHER} /></Labeled>
              </div>
            </Section>
            <Section label="Keadaan tanah" on={form.tanah.on} onToggle={(on) => patch('tanah', { on })}>
              <Labeled label="Keadaan"><Select value={form.tanah.kode} onChange={(kode) => patch('tanah', { kode })} options={TANAH} empty="Pilih" /></Labeled>
            </Section>
            {locked
              ? <p className="text-[13px] lg:col-span-3">Dengan N {form.langit.n}, BMKGSatu mengisi dan mengunci semua awan sendiri.</p>
              : LEVELS.map((level) => <CloudSection key={level.part} level={level} form={form[level.part]} onChange={(next) => setForm((f) => ({ ...f, [level.part]: next }))} />)}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface px-5 py-3">
          <p role="alert" className="mr-auto text-[13px] font-semibold text-red-700">{error}</p>
          <Button variant="ghost" onClick={close}>Batal</Button>
          <Button type="submit" loading={busy}>Simpan</Button>
        </div>
      </form>
    </dialog>
  );
}
