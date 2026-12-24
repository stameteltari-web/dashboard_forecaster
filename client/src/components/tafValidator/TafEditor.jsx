import React, { useEffect, useRef } from 'react';

/**
 * Editor sandi TAF/METAR dengan sorotan token (overlay di belakang textarea).
 * Sorotan hanya digambar bila `tokens` berasal dari teks yang sama (`tokensFor === value`).
 */
const LEVEL_CLASS = {
  error: 'bg-[#DD101A]/12 underline decoration-wavy decoration-[#DD101A] underline-offset-4',
  warning: 'bg-[#FAC016]/25 underline decoration-wavy decoration-[#e5ad06] underline-offset-4',
  info: '',
};
const ROLE_CLASS = {
  header: 'text-slate-400',
  ident: 'text-[#182168]',
  time: 'text-[#1A499A]',
  change: 'text-[#F36821]',
};

const SHARED = 'font-mono text-[15px] leading-7 tracking-wide px-4 py-3 whitespace-pre-wrap break-words';

export default function TafEditor({ value, onChange, tokens, tokensFor, activeTokens = [], textareaRef, placeholder, label = 'Sandi TAF' }) {
  const backRef = useRef(null);
  const localRef = useRef(null);
  const ref = textareaRef || localRef;

  const syncScroll = () => {
    if (backRef.current && ref.current) backRef.current.scrollTop = ref.current.scrollTop;
  };
  useEffect(syncScroll);

  const showMarks = tokens && tokensFor === value;
  const active = new Set(activeTokens);
  const parts = [];
  if (showMarks) {
    let pos = 0;
    tokens.forEach((t) => {
      if (t.start > pos) parts.push(<span key={`g${t.i}`}>{value.slice(pos, t.start)}</span>);
      const cls = [ROLE_CLASS[t.role] || 'text-[#182168]', LEVEL_CLASS[t.level] || '', active.has(t.i) ? 'ring-2 ring-[#1A499A] rounded bg-[#1A499A]/10' : ''].join(' ');
      parts.push(<span key={`t${t.i}`} className={`${cls} rounded-sm`}>{value.slice(t.start, t.end)}</span>);
      pos = t.end;
    });
    if (pos < value.length) parts.push(<span key="tail">{value.slice(pos)}</span>);
  } else parts.push(<span key="all" className="text-[#182168]">{value}</span>);

  return (
    <div className="relative rounded-xl border border-[#E6E7E8] bg-white focus-within:border-[#1A499A] focus-within:ring-2 focus-within:ring-[#1A499A]/15 transition">
      <div ref={backRef} aria-hidden="true" className={`${SHARED} absolute inset-0 overflow-hidden font-semibold pointer-events-none`}>
        {parts}
        {/* spasi ekstra agar baris terakhir yang kosong tetap setinggi textarea */}
        {'​'}
      </div>
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        onScroll={syncScroll}
        spellCheck={false}
        autoCapitalize="characters"
        autoComplete="off"
        rows={6}
        placeholder={placeholder}
        aria-label={label}
        className={`${SHARED} relative block w-full min-h-[11rem] resize-y bg-transparent font-semibold text-transparent caret-[#182168] outline-none placeholder:text-slate-400 placeholder:font-sans placeholder:tracking-normal selection:bg-[#1A499A]/25 selection:text-transparent`}
      />
    </div>
  );
}
