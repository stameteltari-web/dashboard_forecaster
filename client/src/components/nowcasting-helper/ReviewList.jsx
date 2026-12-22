import React from 'react';
import { Badge, Button, fieldClass } from '@/components/form';
import { IGNORED, STATUS, kabLabel } from '@/utils/nowcastingTextParser';

/** Nama yang perlu dicek forecaster: beda ejaan (dicocokkan otomatis) dan tidak cocok. */
export default function ReviewList({ rows, index, onResolve, onFocus }) {
  return (
    <ul className="divide-y divide-[#E6E7E8]">
      {rows.map(({ doc, item, code, ignored, pending }) => {
        const own = index.kabupaten.find((k) => k.name === item.kab);
        const others = index.kabupaten.filter((k) => k !== own);
        const suggestions = item.suggestions.map((c) => index.byCode.get(c)).filter(Boolean);
        return (
          <li key={`${doc.id}-${item.id}`} className="py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <Badge tone={pending ? 'danger' : ignored ? 'neutral' : 'warning'}>
              {pending ? 'Tidak cocok' : ignored ? 'Diabaikan' : item.match === 'none' ? 'Dipilih manual' : 'Beda ejaan'}
            </Badge>
            <div className="min-w-0 flex-1 basis-52 text-sm text-[#182168]">
              <p className="font-semibold">“{item.name}”</p>
              <p className="text-xs text-slate-600">
                {item.kabRaw || 'Tanpa kabupaten'}{item.kabFuzzy ? ` (dibaca ${kabLabel(item.kab)})` : ''}{item.kabRaw && !item.kab ? ' (kabupaten tidak dikenal)' : ''}
                {' · '}{item.status === STATUS.WARNING ? 'Peringatan' : 'Meluas'} · {doc.label}
              </p>
            </div>
            <select
              className={fieldClass({ size: 'sm', invalid: pending, className: 'max-w-[260px]' })}
              aria-label={`Kecamatan untuk ${item.name}`}
              value={ignored ? IGNORED : code || ''}
              onChange={(e) => onResolve(doc.id, item.id, e.target.value)}
            >
              <option value="" disabled>Pilih kecamatan…</option>
              <option value={IGNORED}>Abaikan nama ini</option>
              {suggestions.length > 0 && (
                <optgroup label="Saran">
                  {suggestions.map((k) => <option key={`s-${k.code}`} value={k.code}>{k.name} ({kabLabel(k.kab)})</option>)}
                </optgroup>
              )}
              {[own, ...others].filter(Boolean).map((kab) => (
                <optgroup key={kab.name} label={kabLabel(kab.name)}>
                  {kab.kecamatan.map((k) => <option key={k.code} value={k.code}>{k.name}</option>)}
                </optgroup>
              ))}
            </select>
            {code && <Button variant="ghost" size="sm" icon="fas fa-location-crosshairs" onClick={() => onFocus(code)}>Lihat</Button>}
          </li>
        );
      })}
    </ul>
  );
}
