import React, { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import IconSwapModal from './IconSwapModal';
import { svgPreviewUrl } from './itemContent';

function Thumb({ html }) {
  const url = html ? svgPreviewUrl(html) : '';
  return (
    <span className="w-10 h-10 shrink-0 rounded-lg bg-slate-400 flex items-center justify-center text-xs text-white">
      {url ? <img src={url} alt="" className="w-7 h-7 object-contain" /> : '–'}
    </span>
  );
}

/** Daftar isi tiap item pada elemen berulang. onSwap(item, isi | null); null = kembali ke asli. */
export default function ItemContentPanel({ items, onSwap, onPickImage }) {
  const [editing, setEditing] = useState(null);
  const icons = items.filter((i) => i.kind === 'ikon');
  const texts = items.filter((i) => i.kind === 'teks');
  const reset = (item) => item.replacement !== null && (
    <button type="button" onClick={() => onSwap(item, null)} title="Kembalikan ke asli" aria-label={`Kembalikan ke asli: ${item.label}`} className="p-1 text-[#1A499A] hover:text-[#DD101A]"><RotateCcw size={14} /></button>
  );
  return (
    <div className="space-y-4">
      {icons.length > 0 && (
        <ul className="space-y-2" aria-label="Ikon per item">
          {icons.map((item) => (
            <li key={item.key} className="flex items-center gap-2">
              <Thumb html={item.replacement ?? item.original} />
              <span className="flex-1 min-w-0 text-xs text-slate-700">
                <span className="block truncate" title={item.label}>{item.label}</span>
                {item.count > 1 && <span className="text-slate-500">Dipakai di {item.count} item</span>}
              </span>
              {reset(item)}
              {item.count > 0 && <button type="button" onClick={() => setEditing(item)} aria-label={`Ganti ikon: ${item.label}`} className="rounded-lg border border-[#E6E7E8] px-2 py-1 text-xs font-semibold text-[#1A499A] hover:border-[#1A499A]">Ganti</button>}
            </li>
          ))}
        </ul>
      )}
      {texts.length > 0 && (
        <div className="space-y-2">
          {texts.map((item) => (
            <div key={item.key}>
              <div className="flex items-center justify-between min-h-5 text-xs text-slate-500">
                <span className="truncate" title={item.original}>{item.replacement === null ? (item.count > 1 ? `Dipakai di ${item.count} item` : 'Teks item') : `Asli: ${item.original}`}</span>
                {reset(item)}
              </div>
              <textarea
                aria-label={`Teks item: ${item.original}`}
                rows={2}
                value={item.replacement ?? item.original}
                onChange={(e) => onSwap(item, e.target.value === item.original ? null : e.target.value)}
                className="w-full rounded-lg border border-[#E6E7E8] px-2 py-1.5 text-sm text-[#182168] focus:outline-none focus:border-[#1A499A]"
              />
            </div>
          ))}
          <p className="text-xs text-slate-600">Teks ini berasal dari data. Pengganti hanya dipakai selama teks aslinya persis sama; bila datanya berubah, teks asli tampil lagi.</p>
        </div>
      )}
      {editing && (
        <IconSwapModal
          entry={editing}
          siblings={icons.filter((i) => i.key !== editing.key && /^\s*<svg\b/i.test(i.original))}
          onPick={(html) => { onSwap(editing, html); setEditing(null); }}
          onPickImage={onPickImage}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
