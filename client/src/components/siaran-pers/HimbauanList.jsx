import React from 'react';
import { Button, fieldClass } from '@/components/form';
import RichTextEditor from '@/components/editor/RichTextEditor';
import { newId } from '@/utils/siaranPersText';

const MAX = 10;

/** Himbauan bernomor: teks dokumen, ikon, dan teks singkat khusus infografis. */
export default function HimbauanList({ items, onChange, ikon }) {
  const ubah = (i, p) => onChange(items.map((x, n) => (n === i ? { ...x, ...p } : x)));
  const pindah = (i, arah) => {
    const next = [...items];
    [next[i], next[i + arah]] = [next[i + arah], next[i]];
    onChange(next);
  };
  return (
    <div className="space-y-3">
      <ol className="space-y-3">
        {items.map((h, i) => (
          <li key={h.id} className="rounded-xl border border-[#E6E7E8] bg-[#F5F7FA] p-3">
            <div className="flex items-start gap-2">
              <span className="mt-1.5 w-6 shrink-0 text-center font-display text-sm font-semibold text-[#1A499A]">{i + 1}</span>
              <div className="min-w-0 flex-1 rounded-lg border border-[#E6E7E8] bg-white p-2 text-sm">
                <RichTextEditor value={h.html} onChange={(html) => ubah(i, { html })} placeholder="Isi himbauan di dokumen…"
                  onSplit={items.length < MAX ? (html) => onChange([...items.slice(0, i + 1), { id: newId(), html, ikon: 'pantau', ringkas: '' }, ...items.slice(i + 1)]) : undefined} />
              </div>
              <div className="flex shrink-0 flex-col sm:flex-row">
                <Button variant="ghost" size="sm" icon="fas fa-arrow-up" title="Naik" aria-label={`Naikkan himbauan ${i + 1}`} disabled={i === 0} onClick={() => pindah(i, -1)} />
                <Button variant="ghost" size="sm" icon="fas fa-arrow-down" title="Turun" aria-label={`Turunkan himbauan ${i + 1}`} disabled={i === items.length - 1} onClick={() => pindah(i, 1)} />
                <Button variant="ghost" size="sm" icon="fas fa-trash" title="Hapus" aria-label={`Hapus himbauan ${i + 1}`} onClick={() => onChange(items.filter((_, n) => n !== i))} />
              </div>
            </div>
            <div className="mt-2 grid gap-2 pl-8 md:grid-cols-[220px_minmax(0,1fr)]">
              <select value={h.ikon} onChange={(e) => ubah(i, { ikon: e.target.value })} className={fieldClass({ size: 'sm' })} aria-label={`Ikon himbauan ${i + 1}`}>
                {ikon.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
              <input value={h.ringkas} maxLength={200} onChange={(e) => ubah(i, { ringkas: e.target.value })} className={fieldClass({ size: 'sm' })}
                placeholder="Teks singkat untuk infografis (kosong = teks dokumen)" aria-label={`Teks singkat himbauan ${i + 1}`} />
            </div>
          </li>
        ))}
      </ol>
      {items.length < MAX && (
        <Button variant="secondary" size="sm" icon="fas fa-plus" onClick={() => onChange([...items, { id: newId(), html: '', ikon: 'pantau', ringkas: '' }])}>Tambah himbauan</Button>
      )}
    </div>
  );
}
