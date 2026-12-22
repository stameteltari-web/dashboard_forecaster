import React, { useMemo, useState } from 'react';
import { Button, SegmentedTabs, fieldClass } from '@/components/form';

/**
 * Pilih kecamatan sebagai chip. Grup: Terdekat + per kabupaten (dari pengaturan admin),
 * pencarian lintas grup, dan "Tambah lainnya" untuk kecamatan di luar daftar.
 * value: string[] (urutan sesuai klik), onChange(string[]).
 * onToggle(name) opsional: menggantikan pilih/lepas bawaan (mis. intensitas per kecamatan);
 * chipStyle(name) opsional: warna chip terpilih { backgroundColor, borderColor, color }.
 */
export default function KecamatanPicker({ value = [], onChange, groups = [], nearest = [], disabled, idPrefix = 'kec', onToggle, chipStyle }) {
  const [tab, setTab] = useState('terdekat');
  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState('');

  const tabs = useMemo(() => [
    { id: 'terdekat', label: 'Terdekat' },
    ...groups.map((g, i) => ({ id: `g${i}`, label: g.kabupaten || `Grup ${i + 1}` })),
  ], [groups]);

  const allOptions = useMemo(() => {
    const seen = new Set();
    const out = [];
    groups.forEach((g) => (g.kecamatan || []).forEach((k) => {
      if (!seen.has(k.toLowerCase())) { seen.add(k.toLowerCase()); out.push({ name: k, kab: g.kabupaten }); }
    }));
    return out;
  }, [groups]);

  const q = query.trim().toLowerCase();
  const shown = q
    ? allOptions.filter((o) => o.name.toLowerCase().includes(q)).map((o) => o.name)
    : tab === 'terdekat'
      ? nearest
      : (groups[Number(tab.slice(1))]?.kecamatan || []);

  const selected = new Set(value.map((v) => v.toLowerCase()));
  const toggle = (name) => {
    if (disabled) return;
    if (onToggle) { onToggle(name); return; }
    onChange(selected.has(name.toLowerCase()) ? value.filter((v) => v.toLowerCase() !== name.toLowerCase()) : [...value, name]);
  };
  const addCustom = () => {
    const name = custom.trim().replace(/^kec(amatan)?\.?\s+/i, '');
    if (!name) return;
    if (!selected.has(name.toLowerCase())) toggle(name);
    setCustom('');
  };

  const chip = (name, active) => (
    <button
      key={name}
      type="button"
      onClick={() => toggle(name)}
      disabled={disabled}
      aria-pressed={active}
      style={active ? chipStyle?.(name) : undefined}
      className={`rounded-full border px-3 py-1 text-sm font-semibold transition ${
        active
          ? 'border-[#1A499A] bg-[#1A499A] text-white'
          : 'border-[#E6E7E8] bg-white text-[#182168] hover:border-[#1A499A]/50'
      }`}
    >
      {active && <i className="fas fa-check mr-1 text-xs" aria-hidden="true" />}{name}
    </button>
  );

  return (
    <div className="space-y-3">
      {value.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-display text-xs font-semibold text-slate-600">Terpilih ({value.length}):</span>
          {value.map((v) => chip(v, true))}
          <Button variant="ghost" size="sm" icon="fas fa-times" onClick={() => onChange([])} disabled={disabled}>Kosongkan</Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedTabs size="sm" items={tabs} value={q ? '' : tab} onChange={(id) => { setTab(id); setQuery(''); }} />
        <input
          id={`${idPrefix}-search`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari kecamatan…"
          className={`${fieldClass({ size: 'sm' })} max-w-[200px]`}
          aria-label="Cari kecamatan"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {shown.length ? shown.map((name) => chip(name, selected.has(name.toLowerCase())))
          : <span className="text-xs text-slate-500">Tidak ada kecamatan yang cocok.</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={`${idPrefix}-custom`}
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }}
          placeholder="Kecamatan lain…"
          className={`${fieldClass({ size: 'sm' })} max-w-[220px]`}
          aria-label="Tambah kecamatan lain"
          disabled={disabled}
        />
        <Button variant="secondary" size="sm" icon="fas fa-plus" onClick={addCustom} disabled={disabled || !custom.trim()}>Tambah</Button>
      </div>
    </div>
  );
}
