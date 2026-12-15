import React from 'react';

/** Struktur TAF: grup awal + kelompok perubahan, dengan garis waktu periode validitas. */
const KIND_STYLE = {
  BASE: { bar: 'bg-[#1A499A]/15 border-[#1A499A]/30', chip: 'bg-[#1A499A] text-white' },
  BECMG: { bar: 'bg-[#60A945]/25 border-[#60A945]/50', chip: 'bg-[#60A945] text-white' },
  TEMPO: { bar: 'bg-[#FAC016]/30 border-[#FAC016]/60 bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,rgba(255,255,255,.6)_4px,rgba(255,255,255,.6)_8px)]', chip: 'bg-[#FAC016] text-[#182168]' },
  FM: { bar: 'bg-[#F36821]/20 border-[#F36821]/50', chip: 'bg-[#F36821] text-white' },
  PROB: { bar: 'bg-[#4D99D3]/25 border-[#4D99D3]/50', chip: 'bg-[#4D99D3] text-white' },
};
const styleOf = (kind) => {
  if (kind === 'BASE') return KIND_STYLE.BASE;
  if (kind.startsWith('PROB')) return kind.includes('TEMPO') ? { ...KIND_STYLE.TEMPO, chip: KIND_STYLE.PROB.chip } : KIND_STYLE.PROB;
  return KIND_STYLE[kind] || KIND_STYLE.BASE;
};
const ddhh = (iso) => {
  if (!iso) return '--';
  const d = new Date(iso);
  return `${String(d.getUTCDate()).padStart(2, '0')}${String(d.getUTCHours()).padStart(2, '0')}`;
};

export default function StructureTimeline({ groups, startIso, endIso }) {
  if (!groups?.length) return null;
  const s = startIso ? Date.parse(startIso) : null;
  const e = endIso ? Date.parse(endIso) : null;
  const span = s != null && e != null && e > s ? e - s : null;
  const pct = (iso, fallback) => {
    if (!span || !iso) return fallback;
    return Math.min(100, Math.max(0, ((Date.parse(iso) - s) / span) * 100));
  };
  const ticks = [];
  if (span) {
    for (let t = s; t <= e; t += 3 * 3600000) ticks.push(t);
  }

  return (
    <div className="space-y-2">
      {groups.map((g, idx) => {
        const st = styleOf(g.kind);
        const left = pct(g.startIso, 0);
        const right = g.kind === 'FM' ? 100 : pct(g.endIso, 100);
        return (
          <div key={idx} className="grid grid-cols-[minmax(0,11.5rem)_1fr] gap-3 items-center">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className={`px-1.5 py-0.5 rounded-md font-display text-[11px] font-bold whitespace-nowrap ${st.chip}`}>{g.kind === 'BASE' ? 'AWAL' : g.kind}</span>
                <span className="font-mono text-[11px] text-slate-500">{ddhh(g.startIso)}–{g.kind === 'FM' ? '' : ddhh(g.endIso)}</span>
              </div>
              <p className="font-mono text-[12px] font-semibold text-[#182168] truncate mt-0.5" title={g.text}>{g.text || '—'}</p>
            </div>
            <div className="relative h-6 rounded-md bg-[#F5F7FA] border border-[#E6E7E8]">
              <div
                className={`absolute top-0.5 bottom-0.5 rounded border ${st.bar}`}
                style={{ left: `${left}%`, width: `${Math.max(1.5, right - left)}%` }}
                title={g.reasons?.length ? `Signifikan: ${g.reasons.join('; ')}` : undefined}
              />
            </div>
          </div>
        );
      })}
      {span && (
        <div className="grid grid-cols-[minmax(0,11.5rem)_1fr] gap-3">
          <span className="font-display text-[11px] text-slate-500">Jam UTC</span>
          <div className="relative h-4">
            {ticks.map((t) => (
              <span key={t} className="absolute -translate-x-1/2 font-mono text-[10px] text-slate-500" style={{ left: `${((t - s) / span) * 100}%` }}>
                {String(new Date(t).getUTCHours()).padStart(2, '0')}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
