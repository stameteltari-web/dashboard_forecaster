import React from 'react';
import { CheckCircle2, ChevronDown } from 'lucide-react';

// Skor kualitas sandi dari validator (0–100). Hijau = tanpa temuan, kuning = peringatan, merah = ada galat.
const tone = (q) => {
  if (q.errors) return 'bg-red-100 text-red-700';
  return q.warnings ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700';
};

export function QualityBadge({ quality, open, onToggle }) {
  if (!quality) return <span className="text-[11px] text-slate-400">-</span>;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      title="Lihat hasil validasi"
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-black text-[11px] hover:opacity-80 ${tone(quality)}`}
    >
      {quality.score}
      <ChevronDown size={12} className={open ? 'rotate-180' : ''} />
    </button>
  );
}

/** Rincian temuan. refPrefix: nama acuan sebelum nomor butir (mis. "SOP"). */
export function QualityDetail({ quality, refPrefix, validatorLabel, onOpenValidator }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      {quality.issues.length === 0 ? (
        <p className="flex items-center gap-1.5 font-semibold text-emerald-700">
          <CheckCircle2 size={14} /> Tidak ada galat atau peringatan.
        </p>
      ) : (
        <ul className="space-y-1.5 min-w-0 flex-1">
          {quality.issues.map((iss, k) => (
            <li key={k} className="flex items-start gap-2 text-slate-700">
              <span className={`shrink-0 px-1.5 py-0.5 rounded text-[11px] font-bold ${iss.level === 'error' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>
                {iss.level === 'error' ? 'Galat −20' : 'Peringatan −5'}
              </span>
              <span>{iss.message} <span className="text-slate-500">({/^SOP /.test(iss.ref) ? iss.ref : `${refPrefix} ${iss.ref}`})</span></span>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={onOpenValidator}
        className="shrink-0 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[#1A499A] text-[11px] font-bold hover:bg-sky-50"
      >
        Buka di {validatorLabel}
      </button>
    </div>
  );
}
