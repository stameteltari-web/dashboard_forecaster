import React from 'react';

/**
 * Tab bersegmen. items: [{ id, label, hint?, icon?, dot? }], value, onChange(id).
 * tabIndex: -1 agar tombol Tab keyboard melewati tab ini — opsional.
 * dot: warna titik indikator (mis. ada isian) — opsional.
 */
export default function SegmentedTabs({ items, value, onChange, size = 'md', className = '', fullWidth = false, tabIndex }) {
  return (
    <div role="tablist" className={`inline-flex flex-wrap gap-1 p-1 rounded-xl bg-[#F5F7FA] border border-[#E6E7E8] ${fullWidth ? 'w-full' : ''} ${className}`}>
      {items.map((it) => {
        const active = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            tabIndex={tabIndex}
            aria-selected={active}
            onClick={() => onChange(it.id)}
            className={`${fullWidth ? 'flex-1' : ''} inline-flex items-center justify-center gap-2 rounded-lg font-display font-semibold transition ${
              size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'
            } ${active ? 'bg-[#1A499A] text-white shadow-sm' : 'text-slate-600 hover:bg-white hover:text-[#182168]'}`}
          >
            {it.icon && <i className={it.icon} aria-hidden="true" />}
            <span className="flex flex-col items-start leading-tight">
              <span>{it.label}</span>
              {it.hint && <span className={`text-[11px] font-medium ${active ? 'text-white/80' : 'text-slate-500'}`}>{it.hint}</span>}
            </span>
            {it.dot && <span className="w-2 h-2 rounded-full" style={{ backgroundColor: it.dot }} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
