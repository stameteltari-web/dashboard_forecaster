import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { describe } from '@/utils/bmkgsatuSinoptik';

const GAP = 8;

/** Rincian template saat disorot atau difokus. Dirender di body karena panelnya memotong isi yang keluar. */
export default function TemplateTooltip({ name, data, className = '', children }) {
  const id = useId();
  const anchorRef = useRef(null);
  const boxRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const a = anchorRef.current.getBoundingClientRect();
    const b = boxRef.current.getBoundingClientRect();
    const clamp = (v, max) => Math.max(GAP, Math.min(v, max - GAP));
    // Panel ada di kanan: tooltip di kirinya. Di layar sempit tidak muat, jadi di bawah atau di atas.
    if (a.left >= b.width + 2 * GAP) setPos({ left: a.left - b.width - GAP, top: clamp(a.top, window.innerHeight - b.height) });
    else {
      const below = a.bottom + GAP + b.height <= window.innerHeight;
      setPos({ left: clamp(a.left, window.innerWidth - b.width), top: below ? a.bottom + GAP : Math.max(GAP, a.top - b.height - GAP) });
    }
    const close = () => setOpen(false);
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [open]);

  const show = () => { setPos(null); setOpen(true); };
  const hide = () => setOpen(false);
  return (
    <span
      ref={anchorRef} className={className} aria-describedby={open ? id : undefined}
      onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}
      onKeyDown={(e) => { if (e.key === 'Escape') hide(); }}
    >
      {children}
      {open && createPortal(
        <div
          ref={boxRef} id={id} role="tooltip"
          style={pos || { left: 0, top: 0, visibility: 'hidden' }}
          className="pointer-events-none fixed z-[60] w-72 max-w-[calc(100vw-16px)] rounded-xl border border-line bg-surface p-3 text-[13px] leading-snug text-slate-700 shadow-xl"
        >
          <p className="mb-1.5 break-words font-display font-semibold text-ink">{name}</p>
          <dl className="space-y-1.5">
            {describe(data).map((s) => (
              <div key={s.title}>
                <dt className="font-semibold text-slate-600">{s.title}</dt>
                {s.lines.map((line) => <dd key={line}>{line}</dd>)}
              </div>
            ))}
          </dl>
        </div>,
        document.body,
      )}
    </span>
  );
}
