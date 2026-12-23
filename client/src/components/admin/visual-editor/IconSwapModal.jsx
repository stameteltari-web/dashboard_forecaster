import React, { useState } from 'react';
import { EyeOff, ImagePlus, X } from 'lucide-react';
import { Button } from '@/components/form';
import { BMKG_COLORS } from './constants';
import { ICONS } from './icons';
import { imageMarkup, lucideMarkup, svgPreviewUrl } from './itemContent';

const TILE = 'flex items-center justify-center rounded-xl border border-[#E6E7E8] hover:border-[#1A499A] focus:outline-none focus:border-[#1A499A]';

/** Pilih pengganti satu ikon di elemen berulang. entry = butir dari readItems(); siblings = butir ikon lain di grup yang sama. */
export default function IconSwapModal({ entry, siblings, onPick, onPickImage, onClose }) {
  const [color, setColor] = useState(entry.color);
  return (
    <div className="fixed inset-0 z-[75] bg-[#182168]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Ganti ikon">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[#E6E7E8]">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#182168]">Ganti ikon</h2>
            <p className="text-xs text-slate-600 truncate">{entry.label}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"><X size={18} /></button>
        </div>
        <div className="p-5 overflow-y-auto space-y-5">
          <div>
            <h3 className="text-xs font-semibold text-slate-600 mb-2">Warna ikon</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {BMKG_COLORS.map((c) => (
                <button key={c.hex} type="button" title={c.name} aria-label={`Warna ${c.name}`} aria-pressed={color === c.hex} onClick={() => setColor(c.hex)} className={`w-7 h-7 rounded-md border ${color === c.hex ? 'ring-2 ring-offset-1 ring-[#1A499A] border-white' : 'border-slate-300'}`} style={{ background: c.hex }} />
              ))}
              <input type="color" aria-label="Warna lain" title="Warna lain" value={color.toLowerCase()} onChange={(e) => setColor(e.target.value.toUpperCase())} className="w-9 h-8 rounded-lg border border-[#E6E7E8] bg-white p-0.5 cursor-pointer" />
            </div>
          </div>
          <div>
            <h3 className="text-xs font-semibold text-slate-600 mb-2">Pilih ikon</h3>
            <div className="grid grid-cols-7 sm:grid-cols-9 gap-2">
              {ICONS.map(([label, Icon]) => (
                <button key={label} type="button" title={label} aria-label={`Ikon ${label}`} onClick={(e) => onPick(lucideMarkup(e.currentTarget.querySelector('svg').outerHTML, color, entry))} className={`${TILE} h-12 bg-slate-400`} style={{ color }}>
                  <Icon size={24} />
                </button>
              ))}
            </div>
          </div>
          {siblings.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-slate-600 mb-2">Ikon lain di grup ini</h3>
              <div className="flex flex-wrap gap-2">
                {siblings.map((s) => <button key={s.key} type="button" title={s.label} aria-label={`Pakai ikon ${s.label}`} onClick={() => onPick(s.original)} className={`${TILE} w-12 h-12 bg-slate-400`}><img src={svgPreviewUrl(s.original)} alt="" className="w-8 h-8 object-contain" /></button>)}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={ImagePlus} onClick={() => onPickImage((file) => onPick(imageMarkup(file, entry)))}>Gambar sendiri</Button>
            <Button size="sm" variant="ghost" icon={EyeOff} onClick={() => onPick('')}>Kosongkan ikon</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
