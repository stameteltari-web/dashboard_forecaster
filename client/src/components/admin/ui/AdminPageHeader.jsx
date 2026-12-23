import React from 'react';
import { Icon } from '@/components/form';

/** Judul seragam halaman admin. Dipasang sekali di AdminLayout; isinya dari navConfig. */
export default function AdminPageHeader({ meta, actionsRef }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 mb-5">
      <div className="flex items-center gap-3 min-w-0">
        {meta.icon && (
          <span className="w-11 h-11 shrink-0 rounded-xl bg-[#1A499A]/10 text-[#1A499A] flex items-center justify-center">
            <Icon icon={meta.icon} size={22} />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold text-[#182168] leading-tight">{meta.label}</h2>
          <p className="text-[13px] text-slate-600 mt-0.5">{meta.subtitle}</p>
        </div>
      </div>
      <div ref={actionsRef} className="flex flex-wrap items-center gap-2 empty:hidden" />
    </header>
  );
}
