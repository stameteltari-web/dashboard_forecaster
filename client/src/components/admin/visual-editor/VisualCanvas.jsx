import React, { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { skeleton } from '@/utils/ejsVisualSource';
import { CANVAS_W, CANVAS_H, SAFE_TOP, SAFE_BOTTOM } from './constants';
import { applyLive, indexOf, instances, isLocked, movePatch, primary, rectOf, resizePatch, syncVisual } from './visualDom';

const HANDLES = [
  ['nw', 0, 0], ['n', 0.5, 0], ['ne', 1, 0], ['e', 1, 0.5], ['se', 1, 1], ['s', 0.5, 1], ['sw', 0, 1], ['w', 0, 0.5],
];
const SNAP_PX = 6;

/** Garis bantu: geser box agar tepi/tengahnya menempel ke kandidat terdekat. */
function snapBox(box, lines, tolerance) {
  const result = { dx: 0, dy: 0, guides: [] };
  for (const [axis, start, size, key] of [['x', box.x, box.w, 'dx'], ['y', box.y, box.h, 'dy']]) {
    let best = null;
    for (const line of lines[axis]) {
      for (const edge of [start, start + size / 2, start + size]) {
        const d = line - edge;
        if (Math.abs(d) <= tolerance && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, line };
      }
    }
    if (best) {
      result[key] = best.d;
      result.guides.push({ axis, at: best.line });
    }
  }
  return result;
}

function boundsOf(rects) {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return { x, y, w: Math.max(...rects.map((r) => r.x + r.w)) - x, h: Math.max(...rects.map((r) => r.y + r.h)) - y };
}

/**
 * Kanvas slide: preview (iframe tanpa script) + lapisan seleksi di atasnya.
 * Semua klik ditangkap lapisan seleksi; elemen dicari dengan elementsFromPoint di dokumen preview.
 */
export default function VisualCanvas({
  ref, rendered, source, tags, selection, unlocked, zoom, showGuides, onSelect, onPatch, onDeepText, onSynced, onDropElement, onZoom,
}) {
  const frameRef = useRef(null);
  const overlayRef = useRef(null);
  const scrollRef = useRef(null);
  const dragRef = useRef(null);
  const latest = useRef({});
  const [boxes, setBoxes] = useState([]);
  const [guides, setGuides] = useState([]);
  const [fit, setFit] = useState(0.5);
  const scale = zoom === 'fit' ? fit : zoom;

  const getDoc = () => frameRef.current?.contentDocument || null;

  const measure = useCallback(() => {
    const doc = frameRef.current?.contentDocument;
    if (!doc) return;
    setBoxes(latest.current.selection.map((index) => {
      const main = primary(doc, index);
      return { index, rects: instances(doc, index).map((el) => ({ ...rectOf(el), main: el === main })).filter((r) => r.w > 0 || r.h > 0) };
    }));
  }, []);

  useImperativeHandle(ref, () => ({
    getDoc,
    getScale: () => scale,
    canvasPoint: (clientX, clientY) => {
      const r = overlayRef.current.getBoundingClientRect();
      return { x: (clientX - r.left) / scale, y: (clientY - r.top) / scale };
    },
  }), [scale]);

  // Sinkronkan preview: HTML baru dari server menggantikan isi dokumen; editan gaya cukup ditambal.
  const shownHtml = useRef(null);
  useLayoutEffect(() => {
    latest.current = { selection, source, rendered, onSynced };
  });
  useLayoutEffect(() => {
    const doc = getDoc();
    if (!doc || !rendered.html) return undefined;
    if (shownHtml.current !== rendered.html) {
      const next = new DOMParser().parseFromString(rendered.html, 'text/html');
      doc.replaceChild(doc.adoptNode(next.documentElement), doc.documentElement);
      shownHtml.current = rendered.html;
    }
    if (skeleton(source) === rendered.skeleton) syncVisual(doc, source);
    measure();
    onSynced(doc);
    let alive = true;
    const refresh = () => { if (alive) { measure(); latest.current.onSynced(doc); } };
    doc.fonts?.ready.then(refresh);
    // Stylesheet font & gambar datang belakangan dan dapat menggeser tata letak.
    const late = setTimeout(refresh, 600);
    return () => { alive = false; clearTimeout(late); };
  }, [rendered, source, measure, onSynced]);

  useLayoutEffect(() => { measure(); }, [selection, measure]);

  useEffect(() => {
    const el = scrollRef.current;
    const update = () => setFit(Number(Math.max(0.2, Math.min((el.clientWidth - 48) / CANVAS_W, (el.clientHeight - 48) / CANVAS_H, 1)).toFixed(3)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    const onWheel = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      onZoom(Math.min(2, Math.max(0.2, Number((scale * (e.deltaY < 0 ? 1.1 : 0.9)).toFixed(2)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scale, onZoom]);

  const toCanvas = (e) => {
    const r = overlayRef.current.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };

  /** Rantai elemen (terluar → terdalam) di bawah kursor; elemen terkunci dilewati. */
  const chainAt = (p) => {
    const doc = getDoc();
    if (!doc) return [];
    for (const hit of doc.elementsFromPoint(p.x, p.y)) {
      const el = hit.closest('[data-ve-src]');
      if (!el) continue;
      const chain = [];
      for (let t = tags[indexOf(el)]; t; t = t.parent === null ? null : tags[t.parent]) {
        if (!/(^|\s)visual-layer(\s|$)/.test(t.cls)) chain.unshift(t.index);
      }
      if (chain.length && !isLocked(tags, chain[chain.length - 1], unlocked)) return chain;
    }
    return [];
  };

  const pick = (chain, { deepest, deeper }) => {
    if (!chain.length) return null;
    if (deepest) return chain[chain.length - 1];
    const current = selection.length === 1 ? selection[0] : null;
    if (deeper) return chain[chain.indexOf(current) + 1] ?? chain[chain.length - 1];
    if (chain.some((i) => selection.includes(i))) return chain.find((i) => selection.includes(i));
    // Tetap di tingkat yang sama dengan elemen terpilih (saudara di wadah yang sama).
    const parentAt = current === null ? -1 : chain.indexOf(tags[current]?.parent);
    return parentAt >= 0 ? chain[parentAt + 1] : chain[0];
  };

  const snapLines = (excluded) => {
    const doc = getDoc();
    const lines = { x: [0, 60, CANVAS_W / 2, CANVAS_W - 60, CANVAS_W], y: [0, SAFE_TOP, CANVAS_H / 2, CANVAS_H - SAFE_BOTTOM, CANVAS_H] };
    const isInside = (t) => { for (let c = t; c; c = c.parent === null ? null : tags[c.parent]) if (excluded.includes(c.index)) return true; return false; };
    const parents = new Set(excluded.map((i) => tags[i]?.parent ?? null));
    for (const t of tags) {
      const near = t.parent === null || parents.has(t.parent) || (t.type && t.parent !== null);
      if (!near || isInside(t) || /(^|\s)(background|visual-layer)(\s|$)/.test(t.cls)) continue;
      for (const el of instances(doc, t.index)) {
        const r = rectOf(el);
        if (!r.w || !r.h) continue;
        lines.x.push(r.x, r.x + r.w / 2, r.x + r.w);
        lines.y.push(r.y, r.y + r.h / 2, r.y + r.h);
      }
    }
    return lines;
  };

  const startDrag = (e, drag) => {
    overlayRef.current.setPointerCapture(e.pointerId);
    dragRef.current = { ...drag, start: toCanvas(e), moved: false, undo: [], patches: [] };
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const chain = chainAt(toCanvas(e));
    const index = pick(chain, { deepest: e.ctrlKey || e.metaKey });
    if (index === null) { onSelect([]); return; }
    let next = selection;
    if (e.shiftKey) next = selection.includes(index) ? selection.filter((i) => i !== index) : [...selection.filter((i) => !chain.includes(i)), index];
    else if (!selection.includes(index)) next = [index];
    if (next !== selection) onSelect(next);
    if (next.length && !e.shiftKey) startDrag(e, { mode: 'move', items: next });
  };

  const handleResizeDown = (e, handle) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const el = primary(getDoc(), selection[0]);
    if (el) startDrag(e, { mode: 'resize', handle, items: [selection[0]], rect: rectOf(el), keepRatio: /^(img|svg)$/i.test(el.tagName) });
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    const doc = getDoc();
    const p = toCanvas(e);
    let dx = p.x - drag.start.x;
    let dy = p.y - drag.start.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) * scale < 3) return;
      drag.moved = true;
      drag.lines = snapLines(drag.items);
      drag.rects = drag.items.map((i) => rectOf(primary(doc, i)));
    }
    drag.undo.forEach((fn) => fn());
    drag.undo = [];
    const tolerance = e.altKey ? 0 : SNAP_PX / scale;
    if (drag.mode === 'move') {
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const b = boundsOf(drag.rects);
      const snap = tolerance ? snapBox({ ...b, x: b.x + dx, y: b.y + dy }, drag.lines, tolerance) : { dx: 0, dy: 0, guides: [] };
      setGuides(snap.guides);
      drag.patches = drag.items.map((index) => ({ index, styles: movePatch(primary(doc, index), dx + snap.dx, dy + snap.dy) }));
    } else {
      const { rect: r, handle } = drag;
      const t = { ...r };
      if (handle.includes('e')) t.w = r.w + dx;
      if (handle.includes('s')) t.h = r.h + dy;
      if (handle.includes('w')) { t.w = r.w - dx; t.x = r.x + dx; }
      if (handle.includes('n')) { t.h = r.h - dy; t.y = r.y + dy; }
      const corner = handle.length === 2;
      if (corner && drag.keepRatio !== e.shiftKey && r.w && r.h) {
        const k = Math.max(t.w / r.w, t.h / r.h, 0.02);
        t.w = r.w * k; t.h = r.h * k;
        if (handle.includes('w')) t.x = r.x + r.w - t.w;
        if (handle.includes('n')) t.y = r.y + r.h - t.h;
      }
      if (t.w < 4) { if (handle.includes('w')) t.x = r.x + r.w - 4; t.w = 4; }
      if (t.h < 4) { if (handle.includes('n')) t.y = r.y + r.h - 4; t.h = 4; }
      const target = { x: t.x, y: t.y };
      if (corner || /[ew]/.test(handle)) target.w = t.w;
      if (corner || /[ns]/.test(handle)) target.h = t.h;
      drag.patches = [{ index: drag.items[0], styles: resizePatch(doc, drag.items[0], target) }];
    }
    drag.undo = drag.patches.map(({ index, styles }) => applyLive(doc, index, styles));
    measure();
  };

  const endDrag = (commit) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setGuides([]);
    if (!drag) return;
    drag.undo.forEach((fn) => fn());
    if (commit && drag.moved && drag.patches.length) onPatch(drag.patches);
    else measure();
  };

  const handleDoubleClick = (e) => {
    const chain = chainAt(toCanvas(e));
    if (!chain.length) return;
    const last = chain[chain.length - 1];
    if (selection.length === 1 && selection[0] === last) onDeepText(last);
    else onSelect([pick(chain, { deeper: true })]);
  };

  const single = boxes.length === 1 && !isLocked(tags, boxes[0].index, unlocked) ? boxes[0].rects.find((r) => r.main) : null;

  return (
    <div ref={scrollRef} className="flex-1 min-w-0 min-h-0 overflow-auto bg-slate-300/60 flex p-6">
      <div className="relative shrink-0 m-auto shadow-2xl bg-white" style={{ width: CANVAS_W * scale, height: CANVAS_H * scale }}>
        <iframe
          ref={frameRef}
          title="Kanvas slide infografis"
          // Tanpa allow-scripts: isi slide tidak pernah menjalankan JavaScript di portal.
          sandbox="allow-same-origin"
          srcDoc="<!DOCTYPE html><html><head></head><body></body></html>"
          onLoad={() => {
            // srcDoc awal selesai dimuat setelah efek pertama: pasang ulang isi terbaru.
            const { rendered: r, source: s, onSynced: done } = latest.current;
            const doc = getDoc();
            if (!r?.html || !doc) return;
            const next = new DOMParser().parseFromString(r.html, 'text/html');
            doc.replaceChild(doc.adoptNode(next.documentElement), doc.documentElement);
            if (skeleton(s) === r.skeleton) syncVisual(doc, s);
            measure();
            done(doc);
          }}
          style={{ width: CANVAS_W, height: CANVAS_H, transform: `scale(${scale})`, transformOrigin: 'top left', border: 'none' }}
        />
        <div
          ref={overlayRef}
          data-testid="ve-overlay"
          className="absolute inset-0 overflow-visible touch-none select-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={() => endDrag(true)}
          onPointerCancel={() => endDrag(false)}
          onDoubleClick={handleDoubleClick}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); onDropElement(toCanvas(e)); }}
        >
          {showGuides && (
            <>
              <div className="absolute inset-x-0 top-0 border-b border-dashed border-[#DD101A]/70 pointer-events-none" style={{ height: SAFE_TOP * scale }} />
              <div className="absolute inset-x-0 bottom-0 border-t border-dashed border-[#DD101A]/70 pointer-events-none" style={{ height: SAFE_BOTTOM * scale }} />
            </>
          )}
          {guides.map((g) => (
            <div
              key={`${g.axis}${g.at}`}
              className="absolute bg-[#F36821] pointer-events-none"
              style={g.axis === 'x' ? { left: g.at * scale, top: 0, bottom: 0, width: 1 } : { top: g.at * scale, left: 0, right: 0, height: 1 }}
            />
          ))}
          {boxes.map((b) => b.rects.map((r, i) => (
            <div
              key={`${b.index}-${i}`}
              className={`absolute pointer-events-none border-[#4D99D3] ${r.main ? 'border-2' : 'border border-dashed'}`}
              style={{ left: r.x * scale - 1, top: r.y * scale - 1, width: r.w * scale + 2, height: r.h * scale + 2, boxShadow: '0 0 0 1px rgba(255,255,255,0.7)' }}
            />
          )))}
          {single && HANDLES.map(([id, fx, fy]) => (
            <div
              key={id}
              data-handle={id}
              onPointerDown={(e) => handleResizeDown(e, id)}
              className="absolute w-3 h-3 -ml-1.5 -mt-1.5 bg-white border-2 border-[#1A499A] rounded-sm"
              style={{ left: (single.x + single.w * fx) * scale, top: (single.y + single.h * fy) * scale, cursor: `${id}-resize` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
