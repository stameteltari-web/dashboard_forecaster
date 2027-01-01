import React from 'react';
import { Badge, Button, fieldClass } from '@/components/form';

/**
 * Daftar dua kolom yang terisi otomatis dari teks dan bisa diubah (faktor infografis, glosarium).
 * keys: [kolom pendek, kolom panjang]. onChange(null) = kembali ke otomatis.
 */
export default function BarisList({ items, manual, onChange, keys, labels, maxLen, max, addLabel, emptyText }) {
  const [a, b] = keys;
  const ubah = (i, key, v) => onChange(items.map((x, n) => (n === i ? { ...x, [key]: v } : x)));
  return (
    <div>
      {items.length === 0 && <p className="text-sm text-slate-500">{emptyText}</p>}
      <ul className="space-y-2">
        {items.map((x, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <input value={x[a]} maxLength={maxLen[0]} onChange={(e) => ubah(i, a, e.target.value)} className={`${fieldClass({ size: 'sm' })} sm:!w-56`} aria-label={`${labels[0]} ${i + 1}`} placeholder={labels[0]} />
            <input value={x[b]} maxLength={maxLen[1]} onChange={(e) => ubah(i, b, e.target.value)} className={`${fieldClass({ size: 'sm' })} min-w-0 flex-1`} aria-label={`${labels[1]} ${i + 1}`} placeholder={labels[1]} />
            <Button variant="ghost" size="sm" icon="fas fa-times" aria-label={`Hapus ${labels[0]} ${i + 1}`} title="Hapus" onClick={() => onChange(items.filter((_, n) => n !== i))} />
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Badge tone={manual ? 'warning' : 'success'} icon={manual ? 'fas fa-pen' : 'fas fa-magic'}>{manual ? 'Diedit manual' : 'Otomatis dari teks'}</Badge>
        {items.length < max && <Button variant="ghost" size="sm" icon="fas fa-plus" onClick={() => onChange([...items, { [a]: '', [b]: '' }])}>{addLabel}</Button>}
        {manual && <Button variant="ghost" size="sm" icon="fas fa-undo" onClick={() => onChange(null)}>Kembali ke otomatis</Button>}
      </div>
    </div>
  );
}
