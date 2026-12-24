import React, { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, SegmentedTabs } from '@/components/form';
import { STATUS, kabLabel } from '@/utils/nowcastingTextParser';
import { COLORS, MAP_H, MAP_W, VIEWS, layoutPanels, placeLabels } from './mapLayout';

const HOME = { x: 0, y: 0, k: 1 };
const MAX_ZOOM = 14;
const FONT = 'Arial, Helvetica, sans-serif';
const LEGEND = [
  { color: COLORS.PERINGATAN, label: 'Peringatan dini' },
  { color: COLORS.MELUAS, label: 'Dapat meluas' },
  { color: COLORS.none, label: 'Tidak disebut' },
];
const statusLabel = (s) => (s === STATUS.WARNING ? 'Peringatan dini' : s === STATUS.SPREAD ? 'Dapat meluas' : 'Tidak disebut');

const clampView = (v) => {
  const k = Math.min(MAX_ZOOM, Math.max(1, v.k));
  return {
    k,
    x: Math.min(Math.max(v.x, 0), MAP_W - MAP_W / k),
    y: Math.min(Math.max(v.y, 0), MAP_H - MAP_H / k),
  };
};
const zoomAt = (v, factor, px, py) => {
  const k = Math.min(MAX_ZOOM, Math.max(1, v.k * factor));
  return clampView({ k, x: px - ((px - v.x) * v.k) / k, y: py - ((py - v.y) * v.k) / k });
};

/** Path kecamatan & batas kabupaten; ketebalan garis diwarisi dari <g> induk agar tidak dirender ulang saat zoom. */
const PanelPaths = memo(function PanelPaths({ panel, merged }) {
  return (
    <>
      {panel.kecShapes.map((k) => (
        <path key={k.code} d={k.d} data-code={k.code} fill={COLORS[merged.get(k.code)?.status] || COLORS.none} />
      ))}
    </>
  );
});
const PanelBorders = memo(function PanelBorders({ panel }) {
  return panel.kabShapes.map((k) => <path key={k.name} d={k.d} />);
});

const escapeXml = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));

/**
 * Peta kecamatan NTT besar (SVG, tanpa library). merged: Map kode → { status, sources }.
 * ref.focusOn(code): perbesar & sorot satu kecamatan.
 */
const KecamatanMap = forwardRef(function KecamatanMap({ shapes, merged, sourceLabel, exportLines = [], onError }, ref) {
  const [viewId, setViewId] = useState('semua');
  const [view, setView] = useState(HOME);
  const [labels, setLabels] = useState(null); // null = bawaan: aktif di tab pulau
  const [showKab, setShowKab] = useState(true);
  const [hover, setHover] = useState(null);
  const [focus, setFocus] = useState(null);
  const [full, setFull] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [exporting, setExporting] = useState(false);
  const svgRef = useRef(null);
  const dragRef = useRef(null);

  const showKec = labels ?? viewId !== 'semua';
  const panels = useMemo(() => layoutPanels(viewId, shapes), [viewId, shapes]);
  const kecByCode = useMemo(() => new Map(shapes.kec.map((k) => [k.code, k])), [shapes]);
  const placed = useMemo(
    () => placeLabels(panels, { zoom: view.k, showKec, showKab, isMarked: (c) => merged.has(c) }),
    [panels, view.k, showKec, showKab, merged],
  );

  const changeView = (id) => { setViewId(id); setView(HOME); setHover(null); };

  useImperativeHandle(ref, () => ({
    focusOn(code) {
      const kec = kecByCode.get(code);
      if (!kec) return;
      const target = viewId !== 'semua' && !panels.some((p) => p.kab.includes(kec.kab)) ? 'semua' : viewId;
      const p = layoutPanels(target, shapes).find((q) => q.kab.includes(kec.kab));
      const [x0, y0, x1, y1] = kec.bounds;
      const k = Math.min(6, Math.max(1.5, 0.22 * Math.min(MAP_W / ((x1 - x0) * p.s), MAP_H / ((y1 - y0) * p.s))));
      setViewId(target);
      setView(clampView({
        k,
        x: p.tx + ((x0 + x1) / 2) * p.s - MAP_W / k / 2,
        y: p.ty + ((y0 + y1) / 2) * p.s - MAP_H / k / 2,
      }));
      setFocus(code);
    },
  }), [kecByCode, panels, shapes, viewId]);

  const toCanvas = useCallback((e) => {
    const m = svgRef.current?.getScreenCTM();
    if (!m) return [0, 0];
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [pt.x, pt.y];
  }, []);

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const [px, py] = toCanvas(e);
      setView((v) => zoomAt(v, e.deltaY < 0 ? 1.25 : 0.8, px, py));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [toCanvas, full]);

  useEffect(() => {
    if (!full) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    const m = svgRef.current.getScreenCTM();
    dragRef.current = { cx: e.clientX, cy: e.clientY, view, unit: 1 / m.a, code: e.target.dataset?.code || null, moved: false };
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (d) {
      const dx = e.clientX - d.cx;
      const dy = e.clientY - d.cy;
      if (!d.moved && Math.hypot(dx, dy) < 4) return;
      if (!d.moved) { d.moved = true; setDragging(true); setHover(null); svgRef.current.setPointerCapture?.(e.pointerId); }
      setView(clampView({ k: d.view.k, x: d.view.x - dx * d.unit, y: d.view.y - dy * d.unit }));
      return;
    }
    const code = e.target.dataset?.code;
    if (!code) { if (hover) setHover(null); return; }
    const r = svgRef.current.getBoundingClientRect();
    setHover({ code, x: e.clientX - r.left, y: e.clientY - r.top, flip: e.clientX - r.left > r.width * 0.65 });
  };
  const onPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    if (d && !d.moved) setFocus((f) => (d.code && d.code !== f ? d.code : null));
  };

  const exportPng = async () => {
    setExporting(true);
    try {
      const clone = svgRef.current.cloneNode(true);
      const lines = exportLines.slice(0, 4);
      const head = 78 + lines.length * 26;
      const foot = 44;
      const H = head + MAP_H + foot;
      ['class', 'style', 'role', 'aria-label'].forEach((a) => clone.removeAttribute(a));
      Object.entries({ x: 0, y: head, width: MAP_W, height: MAP_H }).forEach(([k, v]) => clone.setAttribute(k, v));
      const inner = new XMLSerializer().serializeToString(clone);
      const legend = LEGEND.map((l, i) => `<rect x="${1010 + i * 195}" y="26" width="24" height="24" fill="${l.color}" stroke="#182168"/><text x="${1042 + i * 195}" y="45" font-size="19" fill="#182168">${l.label}</text>`).join('');
      const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="${MAP_W * 2}" height="${H * 2}" viewBox="0 0 ${MAP_W} ${H}" font-family="${FONT}">`
        + `<rect width="${MAP_W}" height="${H}" fill="#fff"/><text x="20" y="48" font-size="30" font-weight="700" fill="#182168">Peta Kecamatan Peringatan Dini Cuaca NTT</text>${legend}`
        + lines.map((t, i) => `<text x="20" y="${82 + i * 26}" font-size="19" fill="#334155">${escapeXml(t)}</text>`).join('')
        + `${inner}<text x="20" y="${H - 15}" font-size="17" fill="#475569">Helper Nowcasting (alat bantu internal) · Skala tiap panel berbeda · Batas wilayah: BPS (HDX COD-AB)</text></svg>`;
      const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
      const img = new Image();
      await new Promise((ok, fail) => { img.onload = ok; img.onerror = () => fail(new Error('Peta tidak dapat diubah menjadi gambar')); img.src = url; });
      const canvas = document.createElement('canvas');
      canvas.width = MAP_W * 2;
      canvas.height = H * 2;
      canvas.getContext('2d').drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
      if (!blob) throw new Error('Gambar PNG gagal dibuat');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Helper_Nowcasting_${viewId}_${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}Z.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (err) {
      onError?.(err.message || 'Gagal mengunduh PNG');
    } finally {
      setExporting(false);
    }
  };

  const z = view.k ** 0.65; // garis menebal perlahan saat zoom
  const focusKec = focus ? kecByCode.get(focus) : null;
  const focusPanel = focusKec ? panels.find((p) => p.kab.includes(focusKec.kab)) : null;
  const hoverKec = hover ? kecByCode.get(hover.code) : null;
  const info = (code) => merged.get(code)?.sources.map((s) => `${statusLabel(s.status)}: ${sourceLabel(s.docId)}`) || [];

  const body = (
    <div data-map-full={full || undefined} className={full ? 'fixed inset-0 z-[10000] bg-white p-3 flex flex-col gap-2' : 'flex flex-col gap-3'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedTabs size="sm" items={VIEWS.map(({ id, label }) => ({ id, label }))} value={viewId} onChange={changeView} />
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-[13px] text-slate-600 cursor-pointer">
            <input type="checkbox" className="accent-[#1A499A]" checked={showKab} onChange={(e) => setShowKab(e.target.checked)} />
            Nama kab/kota
          </label>
          <label className="inline-flex items-center gap-2 text-[13px] text-slate-600 cursor-pointer">
            <input type="checkbox" className="accent-[#1A499A]" checked={showKec} onChange={(e) => setLabels(e.target.checked)} />
            Nama kecamatan
          </label>
          <Button variant="secondary" size="sm" icon="fas fa-minus" aria-label="Perkecil" title="Perkecil" onClick={() => setView((v) => zoomAt(v, 1 / 1.5, v.x + MAP_W / v.k / 2, v.y + MAP_H / v.k / 2))} />
          <Button variant="secondary" size="sm" icon="fas fa-plus" aria-label="Perbesar" title="Perbesar" onClick={() => setView((v) => zoomAt(v, 1.5, v.x + MAP_W / v.k / 2, v.y + MAP_H / v.k / 2))} />
          <Button variant="secondary" size="sm" icon="fas fa-crosshairs" onClick={() => { setView(HOME); setFocus(null); }}>Reset</Button>
          <Button variant="secondary" size="sm" icon={full ? 'fas fa-compress' : 'fas fa-expand'} onClick={() => { setHover(null); setFull(!full); }}>{full ? 'Tutup' : 'Layar penuh'}</Button>
          <Button size="sm" icon="fas fa-download" loading={exporting} onClick={exportPng} title="Unduh tampilan peta saat ini">Unduh PNG</Button>
        </div>
      </div>

      <div className={`relative ${full ? 'flex-1 min-h-0' : ''}`}>
        <svg
          ref={svgRef}
          viewBox={`${view.x} ${view.y} ${MAP_W / view.k} ${MAP_H / view.k}`}
          role="img"
          aria-label="Peta kecamatan Nusa Tenggara Timur"
          className={`block w-full rounded-xl select-none ${full ? 'h-full' : ''} ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          style={{ background: COLORS.sea, touchAction: 'none' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { dragRef.current = null; setDragging(false); }}
          onPointerLeave={() => { if (!dragRef.current?.moved) dragRef.current = null; setHover(null); }}
        >
          <rect width={MAP_W} height={MAP_H} fill={COLORS.sea} />
          {panels.map((p) => (
            <g key={`${viewId}-${p.id}`}>
              <rect x={p.box[0]} y={p.box[1]} width={p.box[2]} height={p.box[3]} fill="none" stroke="#fff" strokeOpacity="0.75" strokeWidth={1.5} />
              <text x={p.box[0] + 14} y={p.box[1] + 31} fill="#fff" fontFamily={FONT} fontSize="23">{p.title}</text>
              <g transform={`translate(${p.tx} ${p.ty}) scale(${p.s})`} strokeLinejoin="round">
                <g stroke="#1b1b1b" strokeWidth={0.9 / z / p.s}><PanelPaths panel={p} merged={merged} /></g>
                <g fill="none" stroke="#000" strokeWidth={2.6 / z / p.s} pointerEvents="none"><PanelBorders panel={p} /></g>
                {focusPanel === p && <path d={focusKec.d} fill="none" stroke="#DD101A" strokeWidth={4 / z / p.s} pointerEvents="none" />}
              </g>
            </g>
          ))}
          <g pointerEvents="none" fontFamily={FONT} textAnchor="middle">
            {placed.kec.map((l) => (
              <text key={l.key} x={l.x} y={l.y + l.size * 0.35} fontSize={l.size} fill="#111" stroke="#fff" strokeWidth={l.size * 0.2} strokeOpacity="0.85" paintOrder="stroke" strokeLinejoin="round">{l.text}</text>
            ))}
            {placed.kab.map((l) => (
              <g key={l.key}>
                <rect x={l.x - l.w / 2} y={l.y - l.h / 2} width={l.w} height={l.h} rx={l.size * 0.2} fill="#fff" fillOpacity="0.9" />
                <text x={l.x} y={l.y + l.size * 0.36} fontSize={l.size} fontWeight="700" fill="#111">{l.text}</text>
              </g>
            ))}
          </g>
        </svg>

        {hoverKec && !dragging && (
          <div
            className="absolute z-10 pointer-events-none max-w-[280px] rounded-lg bg-[#182168] text-white px-3 py-2 text-[13px] shadow-lg"
            style={{ left: hover.x, top: hover.y, transform: `translate(${hover.flip ? 'calc(-100% - 12px)' : '14px'}, 12px)` }}
          >
            <p className="font-display font-semibold">{hoverKec.name}</p>
            <p>{kabLabel(hoverKec.kab)} · {statusLabel(merged.get(hoverKec.code)?.status)}</p>
            {info(hoverKec.code).map((t) => <p key={t} className="text-xs text-white/80">{t}</p>)}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-slate-600">
        {LEGEND.map((l) => (
          <span key={l.label} className="inline-flex items-center gap-2">
            <span className="w-4 h-4 rounded border border-slate-500" style={{ background: l.color }} aria-hidden="true" />{l.label}
          </span>
        ))}
        {focusKec && <span className="font-semibold text-[#182168]">Dipilih: {focusKec.name}, {kabLabel(focusKec.kab)} · {statusLabel(merged.get(focus)?.status)}</span>}
        <span className="text-xs text-slate-500">
          {showKec && placed.skipped > 0 ? `${placed.skipped} nama belum muat, perbesar peta untuk melihatnya. ` : ''}
          Skala tiap panel berbeda. Batas wilayah: BPS (HDX COD-AB).
        </span>
      </div>
    </div>
  );
  return full ? createPortal(body, document.body) : body;
});

export default KecamatanMap;
