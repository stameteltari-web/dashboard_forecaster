import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Database, Eye, EyeOff, Lock, LockOpen } from 'lucide-react';

/** Daftar elemen slide. nodes = [{ index, name, count, hidden, locked, hasData, children }]. */
export default function LayerPanel({ nodes, selection, onSelect, onToggleHidden, onToggleLock }) {
  const [open, setOpen] = useState({});
  if (!nodes.length) return <p className="p-4 text-sm text-slate-600">Tidak ada elemen untuk data ini.</p>;

  const holdsSelection = (n) => n.children.some((c) => selection.includes(c.index) || holdsSelection(c));
  const renderNode = (n, depth) => {
    const isOpen = open[n.index] ?? holdsSelection(n);
    const selected = selection.includes(n.index);
    return (
      <li key={n.index}>
        <div className={`group flex items-center gap-1 pr-2 rounded-lg ${selected ? 'bg-[#1A499A] text-white' : 'text-slate-700 hover:bg-slate-100'}`} style={{ paddingLeft: 4 + depth * 14 }}>
          {n.children.length > 0 ? (
            <button type="button" aria-label={isOpen ? 'Tutup' : 'Buka'} aria-expanded={isOpen} onClick={() => setOpen({ ...open, [n.index]: !isOpen })} className="p-0.5 shrink-0">
              {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          ) : <span className="w-[18px] shrink-0" />}
          <button type="button" onClick={(e) => onSelect(n.index, e.shiftKey)} className={`flex-1 min-w-0 flex items-center gap-1.5 py-1.5 text-left text-xs ${n.hidden ? 'line-through opacity-60' : ''}`}>
            <span className="truncate">{n.name}</span>
            {n.count > 1 && <span className={`shrink-0 text-xs ${selected ? 'text-white/80' : 'text-slate-500'}`}>×{n.count}</span>}
            {n.hasData && <Database size={11} className="shrink-0 opacity-70" aria-label="Berisi data otomatis" />}
          </button>
          <button type="button" onClick={() => onToggleHidden(n.index, !n.hidden)} title={n.hidden ? 'Tampilkan' : 'Sembunyikan'} aria-label={`${n.hidden ? 'Tampilkan' : 'Sembunyikan'} ${n.name}`} className={`p-1 shrink-0 ${n.hidden ? '' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}`}>
            {n.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
          <button type="button" onClick={() => onToggleLock(n.index, !n.locked)} title={n.locked ? 'Buka kunci' : 'Kunci'} aria-label={`${n.locked ? 'Buka kunci' : 'Kunci'} ${n.name}`} className={`p-1 shrink-0 ${n.locked ? '' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}`}>
            {n.locked ? <Lock size={13} /> : <LockOpen size={13} />}
          </button>
        </div>
        {isOpen && n.children.length > 0 && <ul>{n.children.map((c) => renderNode(c, depth + 1))}</ul>}
      </li>
    );
  };
  return <ul className="p-2">{nodes.map((n) => renderNode(n, 0))}</ul>;
}
