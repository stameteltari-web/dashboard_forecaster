import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import api from '@/api/client';
import { Button, SegmentedTabs } from '@/components/form';
import { ARAH_SUDUT } from '@/utils/lewotobiNarrative';
import { geometryToPath, labelPoint, normalizeName, project, viewForBbox } from '@/utils/geoProject';

/**
 * Peta interaktif Info Cuaca Lewotobi (SVG murni, tanpa library).
 * Layer (bawah → atas): layer bawah opsional (screenshot radar / citra satelit, digeser & diskala manual),
 * peta batas wilayah (opacity isi diatur, garis batas selalu 100%), penanda panah & kotak putus-putus.
 * Hasil akhir = JPEG 1600×1200 lewat ref.exportImage() → dipakai sebagai gambar PDF.
 *
 * Setelah ada layer bawah, tampilannya dipilih (TAMPILAN): gambar unggahan saja, overlay, atau peta bawaan saja.
 *
 * value (disimpan di input.map): { view{x,y,s}|null, base{x,y,w,opacity}|null, tampilan, fillOpacity, showMap, showLabels, annotations[] }
 * Koordinat view/base/annotations dalam satuan proyeksi (utils/geoProject.js) → ikut peta saat digeser/zoom.
 */
export const MAP_W = 1200;
export const MAP_H = 900;
const OUT_W = 1600;
const OUT_H = 1200;
const MAX_BASE_PX = 2000;
const MAX_FILE = 15 * 1024 * 1024;
const BASE_POS_KEY = 'lewotobi:mapBase:v1';

const titleLevel = (l) => l.charAt(0) + l.slice(1).toLowerCase();
const LEVEL_COLOR = { WASPADA: '#FAC016', SIAGA: '#F36821', AWAS: '#DD101A' };
const NORMAL_COLOR = '#2F7FD8';
const SEA = '#D7E9F7';
const LAND = '#F3EFE2';
const COLORS = [
  { id: '#DD101A', label: 'Merah' },
  { id: '#FFFFFF', label: 'Putih' },
  { id: '#182168', label: 'Biru tua' },
  { id: '#F36821', label: 'Oranye' },
];

export const EMPTY_MAP = { view: null, base: null, tampilan: 'overlay', fillOpacity: 1, showMap: true, showLabels: false, annotations: [] };

export const TAMPILAN = [
  { id: 'upload', label: 'Peta Upload', icon: 'fas fa-image', info: 'Hanya gambar yang diunggah dan penanda. Batas wilayah, simbol gunung, skala, dan legenda portal tidak ikut.' },
  { id: 'overlay', label: 'Overlay', icon: 'fas fa-layer-group', info: 'Peta batas wilayah ditumpuk di atas gambar yang diunggah.' },
  { id: 'bawaan', label: 'Peta Lokasi Bawaan', icon: 'fas fa-map', info: 'Hanya peta lokasi portal. Gambar yang diunggah tetap tersimpan, tetapi tidak dimuat.' },
];

/** Tampilan yang berlaku. Tanpa gambar unggahan selalu peta bawaan; terbitan lama ditentukan dari showMap. */
export function tampilanOf(map, baseImage) {
  if (!baseImage) return 'bawaan';
  if (map?.showMap === false) return 'upload';
  return map?.tampilan === 'bawaan' ? 'bawaan' : 'overlay';
}

let mapCache = null;
function loadMapData() {
  if (!mapCache) mapCache = api.getLewotobiMap().catch((e) => { mapCache = null; throw e; });
  return mapCache;
}

/** URL gambar (mis. /uploads/…) → { src: dataURL, w, h } agar bisa disematkan saat ekspor. */
export async function urlToBaseImage(url) {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('Layer bawah tersimpan tidak dapat dimuat');
  const blob = await res.blob();
  const src = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('Layer bawah tidak dapat dibaca'));
    fr.readAsDataURL(blob);
  });
  const { w, h } = await imageSize(src);
  return { src, w, h };
}

function imageSize(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve({ w: im.naturalWidth, h: im.naturalHeight, im });
    im.onerror = () => reject(new Error('Gambar tidak dapat dibaca'));
    im.src = src;
  });
}

function readSavedBase() {
  try {
    const v = JSON.parse(localStorage.getItem(BASE_POS_KEY) || 'null');
    return v && [v.x, v.y, v.w].every((n) => typeof n === 'number' && Number.isFinite(n)) ? v : null;
  } catch {
    return null;
  }
}

/** Panah (pangkal x1,y1 → ujung x2,y2) sebagai poligon, ukuran dalam piksel layar dibagi skala. */
function arrowPoints(a, s) {
  const dx = a.x2 - a.x1;
  const dy = a.y2 - a.y1;
  const len = Math.hypot(dx, dy) || 1e-9;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const head = Math.min(len * 0.45, 46 / s);
  const hw = 22 / s;
  const sw = 7 / s;
  const bx = a.x2 - ux * head;
  const by = a.y2 - uy * head;
  const pts = [
    [a.x1 + px * sw, a.y1 + py * sw], [bx + px * sw, by + py * sw], [bx + px * hw, by + py * hw],
    [a.x2, a.y2],
    [bx - px * hw, by - py * hw], [bx - px * sw, by - py * sw], [a.x1 - px * sw, a.y1 - py * sw],
  ];
  return pts.map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(' ');
}

function niceScale(s) {
  const kmPerPx = 111.32 / s;
  const target = 130 * kmPerPx;
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200];
  const km = steps.reduce((best, v) => (Math.abs(v - target) < Math.abs(best - target) ? v : best), steps[0]);
  return { km, px: km / kmPerPx };
}

const LewotobiMapComposer = forwardRef(function LewotobiMapComposer({
  value, onChange, baseImage, onBaseImageChange, selected = [], onToggleKecamatan,
  mode, level, levelGroups = [], arah, disabled,
}, ref) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [tool, setTool] = useState('peta');
  const [draft, setDraft] = useState(null);
  const [hover, setHover] = useState(null);
  const [selAnn, setSelAnn] = useState(-1);
  const [annColor, setAnnColor] = useState('#DD101A');
  const [error, setError] = useState('');
  const [hasSavedPos, setHasSavedPos] = useState(() => Boolean(readSavedBase()));
  const svgRef = useRef(null);
  const fileRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    loadMapData().then(setData).catch((e) => setLoadError(e.message || 'Gagal memuat data peta'));
  }, []);

  const defaultView = useMemo(() => (data ? viewForBbox(data.bbox, MAP_W, MAP_H) : { x: 121.5, y: 8.3, s: 600 }), [data]);
  const state = draft || value || EMPTY_MAP;
  const view = state.view || defaultView;
  const s = view.s;
  const tx = MAP_W / 2 - view.x * s;
  const ty = MAP_H / 2 - view.y * s;

  const stateRef = useRef(state);
  stateRef.current = state;
  const viewRef = useRef(view);
  viewRef.current = view;

  const commit = useCallback((patch) => {
    const cur = stateRef.current;
    onChange({ ...cur, view: cur.view || viewRef.current, ...patch });
  }, [onChange]);

  // ── Geometri (dihitung sekali per data) ─────────────────────────────
  const geo = useMemo(() => {
    if (!data) return null;
    return {
      kab: data.kabupaten.features.map((f) => ({
        name: f.properties.name, detail: f.properties.detail, d: geometryToPath(f.geometry), label: labelPoint(f.geometry),
      })),
      kec: data.kecamatan.features.map((f) => ({
        name: f.properties.name, kab: f.properties.kab, formName: f.properties.formName,
        key: normalizeName(f.properties.formName), keyBps: normalizeName(f.properties.name),
        d: geometryToPath(f.geometry), label: labelPoint(f.geometry),
      })),
      volcano: project(data.volcano.lon, data.volcano.lat),
    };
  }, [data]);

  const selectedSet = useMemo(() => new Set(selected.map(normalizeName)), [selected]);
  const isSelected = (k) => selectedSet.has(k.key) || selectedSet.has(k.keyBps);
  const selColor = mode === 'PD' ? (LEVEL_COLOR[level] || '#F36821') : NORMAL_COLOR;
  // Intensitas berbeda per kecamatan: warna mengikuti level masing-masing.
  const multiLevel = mode === 'PD' && levelGroups.length > 1;
  const levelByKey = useMemo(() => new Map(levelGroups.flatMap((g) => g.kecamatan.map((k) => [normalizeName(k), g.level]))), [levelGroups]);
  const colorOf = (k) => (multiLevel ? LEVEL_COLOR[levelByKey.get(k.key) || levelByKey.get(k.keyBps)] || selColor : selColor);
  const tampilan = tampilanOf(state, baseImage);
  const uploadOnly = tampilan === 'upload';
  const fillOp = baseImage && tampilan === 'bawaan' ? 1 : (state.fillOpacity ?? 1);
  const base = baseImage && state.base && tampilan !== 'bawaan' ? state.base : null;
  const baseH = base ? base.w * (baseImage.h / baseImage.w) : 0;

  // ── Layer bawah ─────────────────────────────────────────────────────
  const placeBase = useCallback((img, how) => {
    const v = viewRef.current;
    const saved = readSavedBase();
    let pos;
    if (how === 'saved' && saved) pos = saved;
    else {
      // Paskan ke tampilan peta saat ini (lebar penuh, tengah vertikal).
      const w = MAP_W / v.s;
      const h = w * (img.h / img.w);
      pos = { x: v.x - w / 2, y: v.y - h / 2, w };
    }
    return { x: pos.x, y: pos.y, w: pos.w, opacity: stateRef.current.base?.opacity ?? 1 };
  }, []);

  /** Bingkai peta yang memuat seluruh gambar unggahan (mode Peta Upload). */
  const frameBase = useCallback((b, img) => {
    const h = b.w * (img.h / img.w);
    return { x: b.x + b.w / 2, y: b.y + h / 2, s: Math.min(MAP_W / b.w, MAP_H / h) };
  }, []);

  // Posisi peta sebelum masuk mode Peta Upload, dikembalikan saat keluar.
  const mapViewRef = useRef(null);
  const pickTampilan = (id) => {
    if (id === tampilan) return;
    const patch = { tampilan: id, showMap: id !== 'upload' };
    if (id === 'upload') {
      mapViewRef.current = viewRef.current;
      const b = stateRef.current.base || placeBase(baseImage, 'fit');
      Object.assign(patch, { base: b, view: frameBase(b, baseImage) });
    } else if (uploadOnly) {
      patch.view = mapViewRef.current;
    }
    commit(patch);
    setTool('peta');
  };

  const loadFile = useCallback(async (file) => {
    setError('');
    if (!file || !/^image\/(png|jpe?g|webp)$/i.test(file.type)) { setError('Berkas harus berupa gambar PNG, JPG, atau WEBP.'); return; }
    if (file.size > MAX_FILE) { setError('Gambar terlalu besar (maks. 15 MB).'); return; }
    const url = URL.createObjectURL(file);
    try {
      const { im } = await imageSize(url);
      const k = Math.min(1, MAX_BASE_PX / Math.max(im.naturalWidth, im.naturalHeight));
      const cv = document.createElement('canvas');
      cv.width = Math.round(im.naturalWidth * k);
      cv.height = Math.round(im.naturalHeight * k);
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(im, 0, 0, cv.width, cv.height);
      const img = { src: cv.toDataURL('image/jpeg', 0.9), w: cv.width, h: cv.height };
      onBaseImageChange(img, { isNew: true });
      const cur = stateRef.current;
      const pos = placeBase(img, readSavedBase() ? 'saved' : 'fit');
      const keepUpload = Boolean(cur.base) && cur.showMap === false; // mengganti gambar tidak mengubah pilihan Peta Upload
      commit({
        base: pos,
        fillOpacity: cur.base || (cur.fillOpacity ?? 1) < 1 ? (cur.fillOpacity ?? 1) : 0.3,
        tampilan: keepUpload ? 'upload' : 'overlay',
        showMap: !keepUpload,
        ...(keepUpload ? { view: frameBase(pos, img) } : {}),
      });
      setTool(keepUpload ? 'peta' : 'base');
    } catch {
      setError('Gambar tidak dapat dibaca.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }, [commit, onBaseImageChange, placeBase, frameBase]);

  // Layer bawah tanpa posisi (terbitan lama / dimuat dari server) → paskan ke tampilan peta.
  useEffect(() => {
    if (!data || !baseImage || stateRef.current.base) return;
    const pos = placeBase(baseImage, 'fit');
    commit({ base: pos, ...(stateRef.current.showMap === false ? { view: frameBase(pos, baseImage) } : {}) });
  }, [data, baseImage, commit, placeBase, frameBase]);

  // Tempel (Ctrl+V) di mana saja selama form terbuka.
  useEffect(() => {
    if (disabled) return undefined;
    const onPaste = (e) => {
      const item = [...(e.clipboardData?.items || [])].find((it) => it.type.startsWith('image/'));
      if (!item) return;
      e.preventDefault();
      loadFile(item.getAsFile());
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [disabled, loadFile]);

  const saveBasePos = (b) => {
    try { localStorage.setItem(BASE_POS_KEY, JSON.stringify({ x: b.x, y: b.y, w: b.w })); setHasSavedPos(true); } catch { /* abaikan */ }
  };

  const scaleBase = (factor, cx, cy) => {
    const b = stateRef.current.base;
    if (!b || !baseImage) return;
    const ax = cx ?? b.x + b.w / 2;
    const ay = cy ?? b.y + (b.w * baseImage.h) / baseImage.w / 2;
    const nb = { ...b, w: b.w * factor, x: ax - (ax - b.x) * factor, y: ay - (ay - b.y) * factor };
    commit({ base: nb });
    saveBasePos(nb);
  };

  const zoomView = (factor, lx = MAP_W / 2, ly = MAP_H / 2) => {
    const v = viewRef.current;
    const ns = Math.min(40000, Math.max(80, v.s * factor));
    // Titik di bawah kursor tetap di tempat.
    const px = v.x + (lx - MAP_W / 2) / v.s;
    const py = v.y + (ly - MAP_H / 2) / v.s;
    commit({ view: { x: px - (lx - MAP_W / 2) / ns, y: py - (ly - MAP_H / 2) / ns, s: ns } });
  };

  // ── Pointer ─────────────────────────────────────────────────────────
  const toLocal = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    return { lx: ((e.clientX - r.left) * MAP_W) / r.width, ly: ((e.clientY - r.top) * MAP_H) / r.height };
  };
  const toProj = ({ lx, ly }, v = viewRef.current) => ({ x: v.x + (lx - MAP_W / 2) / v.s, y: v.y + (ly - MAP_H / 2) / v.s });

  const toolRef = useRef(tool);
  toolRef.current = tool;
  const zoomRef = useRef(zoomView);
  zoomRef.current = zoomView;
  const scaleBaseRef = useRef(scaleBase);
  scaleBaseRef.current = scaleBase;

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return undefined;
    const onWheel = (e) => {
      if (disabled) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const r = el.getBoundingClientRect();
      const lx = ((e.clientX - r.left) * MAP_W) / r.width;
      const ly = ((e.clientY - r.top) * MAP_H) / r.height;
      if (toolRef.current === 'base' && stateRef.current.base) {
        const p = toProj({ lx, ly });
        scaleBaseRef.current(e.deltaY < 0 ? 1.02 : 1 / 1.02, p.x, p.y);
      } else {
        zoomRef.current(factor, lx, ly);
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [disabled, data]);

  const onPointerDown = (e) => {
    if (disabled || e.button > 0) return;
    const l = toLocal(e);
    const p = toProj(l);
    const cur = { ...stateRef.current, view: stateRef.current.view || viewRef.current };
    const annEl = e.target.closest?.('[data-ann]');
    const kecEl = e.target.closest?.('[data-kec]');
    let kind = 'pan';
    if (tool === 'base' && cur.base && baseImage) kind = 'base';
    else if (tool === 'arrow' || tool === 'rect') kind = 'create';
    else if (annEl) kind = 'ann';
    if (kind === 'ann') setSelAnn(Number(annEl.dataset.ann));
    if (kind === 'create') {
      const ann = { type: tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y, color: annColor };
      cur.annotations = [...(cur.annotations || []), ann];
      setSelAnn(cur.annotations.length - 1);
    }
    dragRef.current = { kind, l0: l, p0: p, start: cur, moved: false, annIdx: kind === 'ann' ? Number(annEl.dataset.ann) : cur.annotations.length - 1, kec: kecEl?.dataset.kec };
    setDraft(cur);
    svgRef.current.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) {
      const kecEl = e.target.closest?.('[data-kec]');
      const name = kecEl ? `${kecEl.dataset.label} · ${kecEl.dataset.kab}` : null;
      if (name !== hover) setHover(name);
      return;
    }
    const l = toLocal(e);
    const dlx = l.lx - d.l0.lx;
    const dly = l.ly - d.l0.ly;
    if (Math.hypot(dlx, dly) > 4) d.moved = true;
    const st = d.start;
    const sv = st.view;
    const dx = dlx / sv.s;
    const dy = dly / sv.s;
    let next = st;
    if (d.kind === 'pan') {
      next = { ...st, view: { ...sv, x: sv.x - dx, y: sv.y - dy } };
    } else if (d.kind === 'base') {
      next = { ...st, base: { ...st.base, x: st.base.x + dx, y: st.base.y + dy } };
    } else if (d.kind === 'ann') {
      next = { ...st, annotations: st.annotations.map((a, i) => (i === d.annIdx ? { ...a, x1: a.x1 + dx, y1: a.y1 + dy, x2: a.x2 + dx, y2: a.y2 + dy } : a)) };
    } else if (d.kind === 'create') {
      const p = toProj(l, sv);
      next = { ...st, annotations: st.annotations.map((a, i) => (i === d.annIdx ? { ...a, x2: p.x, y2: p.y } : a)) };
    }
    d.last = next;
    setDraft(next);
  };

  const onPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    const final = d.last || d.start;
    setDraft(null);
    if (d.kind === 'pan' && !d.moved) {
      if (d.kec && onToggleKecamatan) onToggleKecamatan(d.kec);
      setSelAnn(-1);
      return;
    }
    if (d.kind === 'create') {
      const a = final.annotations[d.annIdx];
      const tooSmall = !a || Math.hypot(a.x2 - a.x1, a.y2 - a.y1) * final.view.s < 12;
      if (tooSmall) {
        setSelAnn(-1);
        onChange({ ...final, annotations: final.annotations.filter((_, i) => i !== d.annIdx) });
        return;
      }
    }
    if (d.kind === 'base') saveBasePos(final.base);
    if (d.kind === 'ann' && !d.moved) return;
    onChange(final);
  };

  const onKeyDown = (e) => {
    if (disabled) return;
    const step = e.shiftKey ? 10 : 1;
    const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv && tool === 'base' && state.base) {
      e.preventDefault();
      const nb = { ...state.base, x: state.base.x + mv[0] / s, y: state.base.y + mv[1] / s };
      commit({ base: nb });
      saveBasePos(nb);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selAnn >= 0) {
      e.preventDefault();
      removeAnn(selAnn);
    }
  };

  const removeAnn = (i) => {
    commit({ annotations: (state.annotations || []).filter((_, idx) => idx !== i) });
    setSelAnn(-1);
  };

  const pickColor = (c) => {
    setAnnColor(c);
    if (selAnn >= 0 && state.annotations?.[selAnn]) {
      commit({ annotations: state.annotations.map((a, i) => (i === selAnn ? { ...a, color: c } : a)) });
    }
  };

  const arrowFromArah = () => {
    if (!geo || !ARAH_SUDUT[arah]) return;
    const rad = (ARAH_SUDUT[arah] * Math.PI) / 180;
    const ux = Math.sin(rad);
    const uy = -Math.cos(rad);
    const [vx, vy] = geo.volcano;
    const x2 = vx - ux * 0.04;
    const y2 = vy - uy * 0.04;
    const ann = { type: 'arrow', x1: x2 - ux * 0.28, y1: y2 - uy * 0.28, x2, y2, color: annColor };
    commit({ annotations: [...(state.annotations || []), ann] });
    setSelAnn((state.annotations || []).length);
  };

  // ── Ekspor JPEG ─────────────────────────────────────────────────────
  useImperativeHandle(ref, () => ({
    async exportImage() {
      const el = svgRef.current;
      if (!el || !data) throw new Error('Peta belum dimuat');
      const clone = el.cloneNode(true);
      clone.querySelectorAll('[data-ui]').forEach((n) => n.remove());
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(OUT_W));
      clone.setAttribute('height', String(OUT_H));
      clone.removeAttribute('style');
      clone.removeAttribute('class');
      const xml = new XMLSerializer().serializeToString(clone);
      const { im } = await imageSize(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`);
      const cv = document.createElement('canvas');
      cv.width = OUT_W;
      cv.height = OUT_H;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, OUT_W, OUT_H);
      ctx.drawImage(im, 0, 0, OUT_W, OUT_H);
      return cv.toDataURL('image/jpeg', 0.9);
    },
    isReady: () => Boolean(data),
  }), [data]);

  // ── Render ──────────────────────────────────────────────────────────
  const scale = niceScale(s);
  const anns = state.annotations || [];
  const hasArrow = anns.some((a) => a.type === 'arrow');
  const hasRect = anns.some((a) => a.type === 'rect');
  const legend = uploadOnly ? [] : [
    ...(multiLevel ? levelGroups.map((g) => ({ kind: 'fill', color: LEVEL_COLOR[g.level], text: `Wilayah ${titleLevel(g.level)}` })) : []),
    !multiLevel && selected.length ? { kind: 'fill', color: selColor, text: mode === 'PD' ? `Wilayah terdampak${level ? ` (${titleLevel(level)})` : ''}` : 'Kecamatan yang disebut' } : null,
    { kind: 'volcano', text: 'G. Lewotobi Laki-Laki' },
    hasArrow ? { kind: 'arrow', text: 'Arah gerak awan' } : null,
    hasRect ? { kind: 'rect', text: 'Sebaran awan/asap' } : null,
  ].filter(Boolean);
  const label = (text, x, y, size, opts = {}) => (
    <text x={x} y={y} fontSize={size / s} textAnchor={opts.anchor || 'middle'} dominantBaseline="middle" fontFamily="Arial, Helvetica, sans-serif"
      fontWeight={opts.bold ? 700 : 400} fontStyle={opts.italic ? 'italic' : 'normal'} fill={opts.fill || '#182168'}
      stroke="#FFFFFF" strokeWidth={3 / s} paintOrder="stroke" strokeLinejoin="round" pointerEvents="none">{text}</text>
  );
  const cursor = disabled ? 'default' : tool === 'base' ? 'move' : tool === 'peta' ? (dragRef.current ? 'grabbing' : 'grab') : 'crosshair';

  const toolItems = [
    { id: 'peta', label: 'Geser & pilih', icon: 'fas fa-hand-paper' },
    ...(tampilan === 'overlay' ? [{ id: 'base', label: 'Atur layer bawah', icon: 'fas fa-layer-group' }] : []),
    { id: 'arrow', label: 'Panah', icon: 'fas fa-long-arrow-alt-right' },
    { id: 'rect', label: 'Kotak', icon: 'far fa-square' },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedTabs size="sm" value={tool} onChange={setTool} items={toolItems} />
        <div className="flex items-center gap-1" role="group" aria-label="Zoom peta">
          <Button variant="secondary" size="sm" icon="fas fa-search-plus" aria-label="Perbesar peta" title="Perbesar" onClick={() => zoomView(1.25)} disabled={disabled || !data} />
          <Button variant="secondary" size="sm" icon="fas fa-search-minus" aria-label="Perkecil peta" title="Perkecil" onClick={() => zoomView(0.8)} disabled={disabled || !data} />
          <Button variant="secondary" size="sm" icon="fas fa-compress-arrows-alt" aria-label="Tampilan bawaan" title="Tampilan bawaan" onClick={() => commit({ view: uploadOnly && base ? frameBase(base, baseImage) : defaultView })} disabled={disabled || !data} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E6E7E8] bg-[#F5F7FA] px-3 py-2">
        <span className="font-display text-xs font-semibold text-[#182168]">Layer bawah</span>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
          onChange={(e) => { loadFile(e.target.files?.[0]); e.target.value = ''; }} />
        <Button variant="secondary" size="sm" icon="fas fa-upload" onClick={() => fileRef.current?.click()} disabled={disabled}>
          {baseImage ? 'Ganti' : 'Unggah'}
        </Button>
        {baseImage ? (
          <>
            {tampilan === 'overlay' && (<>
            <Button variant="ghost" size="sm" icon="fas fa-history" disabled={disabled || !hasSavedPos}
              title="Posisi & skala layer bawah terakhir (screenshot dari sumber yang sama)"
              onClick={() => commit({ base: placeBase(baseImage, 'saved') })}>Pakai posisi terakhir</Button>
            <Button variant="ghost" size="sm" icon="fas fa-expand" disabled={disabled}
              onClick={() => commit({ base: placeBase(baseImage, 'fit') })}>Paskan ke peta</Button>
            <Button variant="ghost" size="sm" icon="fas fa-minus" aria-label="Perkecil layer bawah" title="Perkecil layer bawah" disabled={disabled} onClick={() => scaleBase(1 / 1.02)} />
            <Button variant="ghost" size="sm" icon="fas fa-plus" aria-label="Perbesar layer bawah" title="Perbesar layer bawah" disabled={disabled} onClick={() => scaleBase(1.02)} />
            <label className="flex items-center gap-1.5 text-xs text-[#182168]">
              Opacity
              <input type="range" min="0" max="100" value={Math.round((state.base?.opacity ?? 1) * 100)} disabled={disabled}
                onChange={(e) => commit({ base: { ...state.base, opacity: Number(e.target.value) / 100 } })} className="w-24 accent-[#1A499A]" aria-label="Opacity layer bawah" />
            </label>
            </>)}
            <Button variant="ghost" size="sm" icon="fas fa-trash" disabled={disabled}
              onClick={() => { onBaseImageChange(null, { isNew: false }); commit({ base: null, fillOpacity: 1, tampilan: 'overlay', showMap: true, ...(uploadOnly ? { view: mapViewRef.current } : {}) }); setTool('peta'); }}>Hapus</Button>
          </>
        ) : (
          <span className="text-xs text-slate-600">Tempel (Ctrl+V) atau unggah screenshot radar / citra satelit. Tanpa layer bawah, peta dipakai apa adanya.</span>
        )}
      </div>

      {baseImage && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="font-display text-xs font-semibold text-[#182168]">Tampilan peta</span>
          <div className={disabled ? 'pointer-events-none opacity-60' : ''}>
            <SegmentedTabs size="sm" value={tampilan} onChange={(id) => !disabled && pickTampilan(id)} items={TAMPILAN} />
          </div>
          <p className="text-xs text-slate-600">{TAMPILAN.find((t) => t.id === tampilan).info}</p>
        </div>
      )}

      {(loadError || error) && <p className="text-sm font-semibold text-[#DD101A]">{loadError || error}</p>}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="min-w-0">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            className="block h-auto w-full touch-none select-none rounded-xl border border-[#E6E7E8] outline-none focus-visible:ring-2 focus-visible:ring-[#1A499A]/40"
            style={{ cursor, aspectRatio: '4 / 3' }}
            tabIndex={0}
            role="application"
            aria-label="Peta interaktif kawasan G. Lewotobi"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={() => !dragRef.current && setHover(null)}
            onKeyDown={onKeyDown}
          >
            <rect x="0" y="0" width={MAP_W} height={MAP_H} fill={uploadOnly ? '#FFFFFF' : SEA} />
            <g transform={`translate(${tx} ${ty}) scale(${s})`}>
              {base && (
                <image href={baseImage.src} x={base.x} y={base.y} width={base.w} height={baseH}
                  opacity={uploadOnly ? 1 : (base.opacity ?? 1)} preserveAspectRatio="none" />
              )}
              {geo && !uploadOnly && (
                <>
                  <g fill={LAND} fillOpacity={fillOp} stroke="none">
                    {geo.kab.map((k) => <path key={`kf-${k.name}`} d={k.d} />)}
                  </g>
                  <g stroke="none">
                    {geo.kec.map((k) => (
                      <path key={`cf-${k.name}-${k.kab}`} d={k.d} data-kec={k.formName} data-label={k.name} data-kab={k.kab}
                        fill={isSelected(k) ? colorOf(k) : '#000000'}
                        fillOpacity={isSelected(k) ? Math.max(fillOp, 0.35) : 0}
                        pointerEvents="fill" />
                    ))}
                  </g>
                  <g fill="none" stroke="#6B7A8C" strokeWidth={0.9 / s} strokeLinejoin="round" pointerEvents="none">
                    {geo.kec.map((k) => <path key={`cs-${k.name}-${k.kab}`} d={k.d} />)}
                  </g>
                  <g fill="none" stroke="#182168" strokeWidth={1.8 / s} strokeLinejoin="round" pointerEvents="none">
                    {geo.kab.map((k) => <path key={`ks-${k.name}`} d={k.d} />)}
                  </g>
                  {geo.kab.filter((k) => !k.detail && k.label).map((k) => (
                    <g key={`kl-${k.name}`}>{label(k.name.toUpperCase(), k.label[0], k.label[1], 15, { italic: true, bold: true, fill: '#4A5568' })}</g>
                  ))}
                  {geo.kec.filter((k) => k.label && (state.showLabels || isSelected(k))).map((k) => (
                    <g key={`cl-${k.name}-${k.kab}`}>{label(k.name, k.label[0], k.label[1], isSelected(k) ? 13 : 11, { bold: isSelected(k) })}</g>
                  ))}
                </>
              )}
              {geo && !uploadOnly && (
                <g pointerEvents="none">
                  <polygon
                    points={`${geo.volcano[0]},${geo.volcano[1] - 13 / s} ${geo.volcano[0] - 12 / s},${geo.volcano[1] + 9 / s} ${geo.volcano[0] + 12 / s},${geo.volcano[1] + 9 / s}`}
                    fill="#7F4924" stroke="#FFFFFF" strokeWidth={2 / s} />
                  {label('G. Lewotobi Laki-Laki', geo.volcano[0], geo.volcano[1] - 24 / s, 12, { bold: true, fill: '#7F4924' })}
                </g>
              )}
              {anns.map((a, i) => (a.type === 'rect' ? (
                <g key={`a-${i}`} data-ann={i}>
                  <rect x={Math.min(a.x1, a.x2)} y={Math.min(a.y1, a.y2)} width={Math.abs(a.x2 - a.x1)} height={Math.abs(a.y2 - a.y1)}
                    fill="none" stroke={a.color} strokeWidth={4 / s} strokeDasharray={`${16 / s} ${10 / s}`} />
                  <rect x={Math.min(a.x1, a.x2)} y={Math.min(a.y1, a.y2)} width={Math.abs(a.x2 - a.x1)} height={Math.abs(a.y2 - a.y1)}
                    fill="none" stroke="transparent" strokeWidth={14 / s} data-ui="hit" />
                  {selAnn === i && <rect data-ui="sel" x={Math.min(a.x1, a.x2) - 6 / s} y={Math.min(a.y1, a.y2) - 6 / s} width={Math.abs(a.x2 - a.x1) + 12 / s} height={Math.abs(a.y2 - a.y1) + 12 / s} fill="none" stroke="#1A499A" strokeWidth={1.5 / s} strokeDasharray={`${4 / s} ${4 / s}`} />}
                </g>
              ) : (
                <g key={`a-${i}`} data-ann={i}>
                  <polygon points={arrowPoints(a, s)} fill={a.color} stroke={a.color === '#FFFFFF' ? '#182168' : '#FFFFFF'} strokeWidth={3 / s} strokeLinejoin="round" />
                  {selAnn === i && <circle data-ui="sel" cx={a.x1} cy={a.y1} r={7 / s} fill="none" stroke="#1A499A" strokeWidth={2 / s} />}
                </g>
              )))}
            </g>

            {/* Elemen tetap (koordinat layar): mata angin, skala, legenda, atribusi. */}
            {!uploadOnly && (
            <g fontFamily="Arial, Helvetica, sans-serif" pointerEvents="none">
              <g transform={`translate(${MAP_W - 52} 56)`}>
                <circle r="30" fill="#FFFFFF" fillOpacity="0.85" stroke="#182168" strokeWidth="1.5" />
                <polygon points="0,-24 9,6 0,0 -9,6" fill="#182168" />
                <text y="22" fontSize="15" fontWeight="700" textAnchor="middle" fill="#182168">U</text>
              </g>
              <g transform={`translate(${MAP_W - 24 - scale.px} ${MAP_H - 44})`}>
                <rect x="-8" y="-20" width={scale.px + 16} height="34" rx="6" fill="#FFFFFF" fillOpacity="0.85" />
                <rect x="0" y="0" width={scale.px} height="6" fill="#182168" />
                <text x={scale.px / 2} y="-6" fontSize="14" textAnchor="middle" fill="#182168">{scale.km} km</text>
              </g>
              <text x={MAP_W - 14} y={MAP_H - 10} fontSize="12" textAnchor="end" fill="#4A5568" stroke="#FFFFFF" strokeWidth="3" paintOrder="stroke">
                {data?.attribution || ''}
              </text>
              {legend.length > 0 && (
                <g transform={`translate(16 ${MAP_H - 16 - legend.length * 26 - 12})`}>
                  <rect x="0" y="0" width="260" height={legend.length * 26 + 14} rx="8" fill="#FFFFFF" fillOpacity="0.9" stroke="#E6E7E8" />
                  {legend.map((it, i) => (
                    <g key={it.kind} transform={`translate(14 ${20 + i * 26})`}>
                      {it.kind === 'fill' && <rect x="0" y="-9" width="22" height="16" fill={it.color} fillOpacity="0.8" stroke="#6B7A8C" />}
                      {it.kind === 'volcano' && <polygon points="11,-10 1,7 21,7" fill="#7F4924" />}
                      {it.kind === 'arrow' && <polygon points="0,-3 13,-3 13,-8 22,0 13,8 13,3 0,3" fill="#DD101A" />}
                      {it.kind === 'rect' && <rect x="1" y="-8" width="20" height="15" fill="none" stroke="#DD101A" strokeWidth="2.5" strokeDasharray="5 3" />}
                      <text x="32" y="5" fontSize="15" fill="#182168">{it.text}</text>
                    </g>
                  ))}
                </g>
              )}
            </g>
            )}
            {!data && !loadError && (
              <text x={MAP_W / 2} y={MAP_H / 2} fontSize="22" textAnchor="middle" fill="#4A5568" data-ui="loading">Memuat peta…</text>
            )}
          </svg>
          <p className="mt-1.5 min-h-[1.25rem] text-xs text-slate-600">
            {hover && tool === 'peta'
              ? <>Kec. <strong>{hover}</strong> — klik untuk memilih/melepas</>
              : tool === 'base'
                ? 'Seret = geser layer bawah · roda mouse / tombol ± = skala · panah keyboard = geser halus (Shift = 10×)'
                : tool === 'peta' && uploadOnly
                  ? 'Seret = geser gambar · roda mouse = zoom · seret penanda = pindahkan · pilih kecamatan lewat daftar'
                : tool === 'peta'
                  ? 'Seret = geser peta · roda mouse = zoom · klik kecamatan = pilih/lepas · seret penanda = pindahkan'
                  : 'Seret di peta untuk menggambar penanda'}
          </p>
        </div>

        <div className="space-y-3">
          {!uploadOnly && (
          <div className="space-y-2 rounded-xl border border-[#E6E7E8] p-3">
            {!(baseImage && tampilan === 'bawaan') && (
            <label className="block text-xs text-[#182168]">
              <span className="font-display font-semibold">Opacity isi peta: {Math.round(fillOp * 100)}%</span>
              <input type="range" min="0" max="100" value={Math.round(fillOp * 100)} disabled={disabled}
                onChange={(e) => commit({ fillOpacity: Number(e.target.value) / 100 })} className="mt-1 w-full accent-[#1A499A]" aria-label="Opacity isi peta" />
              <span className="text-slate-500">Garis batas tetap 100%.</span>
            </label>
            )}
            <label className="flex items-center gap-2 text-sm text-[#182168]">
              <input type="checkbox" checked={Boolean(state.showLabels)} disabled={disabled}
                onChange={(e) => commit({ showLabels: e.target.checked })} className="h-4 w-4 accent-[#1A499A]" />
              Label semua kecamatan
            </label>
          </div>
          )}

          <div className="space-y-2 rounded-xl border border-[#E6E7E8] p-3">
            <p className="font-display text-xs font-semibold text-[#182168]">Penanda</p>
            <div className="flex items-center gap-1.5" role="group" aria-label="Warna penanda">
              {COLORS.map((c) => (
                <button key={c.id} type="button" onClick={() => pickColor(c.id)} disabled={disabled}
                  aria-label={`Warna ${c.label}`} aria-pressed={annColor === c.id} title={c.label}
                  className={`h-6 w-6 rounded-full border-2 ${annColor === c.id ? 'border-[#1A499A] ring-2 ring-[#1A499A]/30' : 'border-[#E6E7E8]'}`}
                  style={{ backgroundColor: c.id }} />
              ))}
            </div>
            {mode === 'PD' && arah && ARAH_SUDUT[arah] != null && (
              <Button variant="secondary" size="sm" icon="fas fa-location-arrow" onClick={arrowFromArah} disabled={disabled || !geo}>
                Panah dari {arah}
              </Button>
            )}
            {anns.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada penanda. Pilih alat Panah / Kotak lalu seret di peta.</p>
            ) : (
              <ul className="space-y-1">
                {anns.map((a, i) => (
                  <li key={`l-${i}`} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-xs ${selAnn === i ? 'bg-[#1A499A]/10' : ''}`}>
                    <span className="h-3 w-3 rounded-full border border-[#E6E7E8]" style={{ backgroundColor: a.color }} aria-hidden="true" />
                    <button type="button" className="flex-1 text-left text-[#182168]" onClick={() => setSelAnn(i)}>
                      {a.type === 'rect' ? 'Kotak' : 'Panah'} {i + 1}
                    </button>
                    <Button variant="ghost" size="sm" icon="fas fa-times" aria-label={`Hapus ${a.type === 'rect' ? 'kotak' : 'panah'} ${i + 1}`}
                      title="Hapus" disabled={disabled} onClick={() => removeAnn(i)} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

export default LewotobiMapComposer;
