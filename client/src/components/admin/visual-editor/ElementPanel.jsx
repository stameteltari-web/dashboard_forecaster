import React, { useState } from 'react';
import { Circle, Database, ImagePlus, Minus, Square, Type } from 'lucide-react';
import { SHAPES, dataElement, iconElement } from './constants';
import { ICONS } from './icons';

const SHAPE_ICONS = { teks: Type, kotak: Square, lingkaran: Circle, garis: Minus };
const TILE = 'flex flex-col items-center justify-center gap-1 rounded-xl border border-[#E6E7E8] bg-white text-[#1A499A] hover:border-[#1A499A] cursor-grab';

/** Tab Elemen: klik = taruh di tengah slide, seret = taruh di posisi kursor. onDragItem menyimpan elemen yang diseret. */
export default function ElementPanel({ dataFields, onAdd, onDragItem, onPickImage }) {
  const [query, setQuery] = useState('');
  const source = (build) => ({
    draggable: true,
    onClick: (e) => onAdd(build(e.currentTarget)),
    onDragStart: (e) => { e.dataTransfer.setData('text/plain', 'elemen'); e.dataTransfer.effectAllowed = 'copy'; onDragItem(build(e.currentTarget)); },
    onDragEnd: () => onDragItem(null),
  });
  const q = query.trim().toLowerCase();
  const fields = dataFields.filter((f) => !q || f.label.toLowerCase().includes(q) || f.sample.toLowerCase().includes(q));
  return (
    <div className="p-3 space-y-5">
      <p className="text-xs text-slate-600">Klik untuk menaruh di tengah slide, atau seret ke posisi yang diinginkan.</p>
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(SHAPES).map(([id, shape]) => {
          const Icon = SHAPE_ICONS[id];
          return <button key={id} type="button" {...source(() => shape)} className={`${TILE} h-16 text-xs font-semibold`}><Icon size={20} />{shape.label}</button>;
        })}
        <button type="button" onClick={onPickImage} className={`${TILE} h-16 text-xs font-semibold cursor-pointer`}><ImagePlus size={20} />Gambar</button>
      </div>
      <div>
        <h3 className="text-xs font-semibold text-slate-600 mb-2">Ikon</h3>
        <div className="grid grid-cols-6 gap-1.5">
          {ICONS.map(([label, Icon]) => (
            <button key={label} type="button" title={label} aria-label={`Ikon ${label}`} {...source((el) => iconElement(el.querySelector('svg').outerHTML))} className={`${TILE} h-9`}><Icon size={24} strokeWidth={1.8} className="w-5 h-5" /></button>
          ))}
        </div>
      </div>
      <div>
        <h3 className="text-xs font-semibold text-slate-600 mb-2">Data form (terisi otomatis)</h3>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari data…" aria-label="Cari data form" className="w-full rounded-lg border border-[#E6E7E8] px-2.5 py-1.5 text-sm mb-2 focus:outline-none focus:border-[#1A499A]" />
        <div className="space-y-1.5">
          {fields.map((f) => (
            <button key={f.key} type="button" {...source(() => dataElement(f.expression, f.isImage))} className="w-full text-left rounded-lg border border-[#E6E7E8] bg-white px-2.5 py-1.5 hover:border-[#1A499A] cursor-grab">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#182168]"><Database size={12} className="shrink-0 text-[#1A499A]" /><span className="truncate">{f.label}</span></span>
              <span className="block truncate text-xs text-slate-600 mt-0.5">{f.sample}</span>
            </button>
          ))}
          {!fields.length && <p className="text-xs text-slate-600">Tidak ada data yang cocok.</p>}
        </div>
      </div>
    </div>
  );
}
