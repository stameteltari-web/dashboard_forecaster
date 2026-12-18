import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, SegmentedTabs } from '@/components/form';
import { ARAH_SUDUT } from '@/utils/lewotobiNarrative';

/**
 * Potong screenshot radar (rasio tetap 4:3) + panah arah gerak awan, tanpa dependency.
 * Gambar masuk lewat Ctrl+V (tempel) atau Unggah. Hasil = JPEG data URL (≤ 1600 px) via onChange.
 * Posisi bingkai terakhir disimpan relatif di localStorage → tombol "Pakai potongan terakhir".
 */
const RATIO = 4 / 3;
const MAX_OUT_W = 1600;
const CROP_KEY = 'lewotobi:radarCrop:v1';
const MAX_FILE = 15 * 1024 * 1024;

function fullCrop(w, h) {
  let cw = w;
  let ch = cw / RATIO;
  if (ch > h) { ch = h; cw = ch * RATIO; }
  return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch };
}

function clampCrop(c, w, h) {
  let cw = Math.max(80, Math.min(c.w, w, h * RATIO));
  const ch = cw / RATIO;
  cw = ch * RATIO;
  return { x: Math.min(Math.max(0, c.x), w - cw), y: Math.min(Math.max(0, c.y), h - ch), w: cw, h: ch };
}

function readSavedCrop() {
  try {
    const v = JSON.parse(localStorage.getItem(CROP_KEY) || 'null');
    return v && [v.x, v.y, v.w].every((n) => typeof n === 'number') ? v : null;
  } catch {
    return null;
  }
}

function drawArrow(ctx, x, y, angleDeg, size) {
  const len = size;
  const head = size * 0.42;
  const shaft = size * 0.16;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((angleDeg * Math.PI) / 180);
  // Panah menunjuk ke atas (−y) sebelum diputar; titik (x,y) = pangkal panah.
  ctx.beginPath();
  ctx.moveTo(-shaft / 2, 0);
  ctx.lineTo(-shaft / 2, -(len - head));
  ctx.lineTo(-head / 1.4, -(len - head));
  ctx.lineTo(0, -len);
  ctx.lineTo(head / 1.4, -(len - head));
  ctx.lineTo(shaft / 2, -(len - head));
  ctx.lineTo(shaft / 2, 0);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, size * 0.06);
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
  ctx.fillStyle = '#DD101A';
  ctx.fill();
  ctx.restore();
}

export default function RadarCropper({ arah, arrowEnabled, existingUrl, disabled, onChange }) {
  const [img, setImg] = useState(null);
  const [crop, setCrop] = useState(null);
  const [arrow, setArrow] = useState(null); // { fx, fy } relatif terhadap bingkai
  const [tool, setTool] = useState('crop');
  const [error, setError] = useState('');
  const [hasSaved, setHasSaved] = useState(() => Boolean(readSavedCrop()));
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const fileRef = useRef(null);
  const dragRef = useRef(null);
  const activeTool = arrowEnabled ? tool : 'crop';

  const loadFile = useCallback((file) => {
    setError('');
    if (!file || !/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
      setError('Berkas harus berupa gambar PNG, JPG, atau WEBP.');
      return;
    }
    if (file.size > MAX_FILE) {
      setError('Gambar terlalu besar (maks. 15 MB).');
      return;
    }
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      setImg(im);
      setCrop(fullCrop(im.naturalWidth, im.naturalHeight));
      setArrow(null);
      setTool('crop');
      URL.revokeObjectURL(url);
    };
    im.onerror = () => setError('Gambar tidak dapat dibaca.');
    im.src = url;
  }, []);

  // Tempel (Ctrl+V) di mana saja pada halaman selama form terbuka.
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

  // Gambar ulang kanvas editor.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !img || !crop) return;
    const width = wrapRef.current?.clientWidth || 640;
    const scale = width / img.naturalWidth;
    cv.width = Math.round(img.naturalWidth * scale);
    cv.height = Math.round(img.naturalHeight * scale);
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    const c = { x: crop.x * scale, y: crop.y * scale, w: crop.w * scale, h: crop.h * scale };
    ctx.fillStyle = 'rgba(24,33,104,0.55)';
    ctx.fillRect(0, 0, cv.width, c.y);
    ctx.fillRect(0, c.y + c.h, cv.width, cv.height - c.y - c.h);
    ctx.fillRect(0, c.y, c.x, c.h);
    ctx.fillRect(c.x + c.w, c.y, cv.width - c.x - c.w, c.h);
    ctx.strokeStyle = '#FAC016';
    ctx.lineWidth = 2;
    ctx.strokeRect(c.x, c.y, c.w, c.h);
    ctx.fillStyle = '#FAC016';
    ctx.fillRect(c.x + c.w - 9, c.y + c.h - 9, 14, 14);
    if (arrowEnabled && arrow && arah) {
      drawArrow(ctx, c.x + arrow.fx * c.w, c.y + arrow.fy * c.h, ARAH_SUDUT[arah] ?? 0, c.w * 0.13);
    }
  }, [img, crop, arrow, arah, arrowEnabled]);

  // Hasil akhir (JPEG) → parent.
  useEffect(() => {
    if (!img || !crop) return undefined;
    const t = setTimeout(() => {
      const outW = Math.min(MAX_OUT_W, Math.round(crop.w));
      const outH = Math.round(outW / RATIO);
      const cv = document.createElement('canvas');
      cv.width = outW;
      cv.height = outH;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, outW, outH);
      const withArrow = Boolean(arrowEnabled && arrow && arah);
      if (withArrow) drawArrow(ctx, arrow.fx * outW, arrow.fy * outH, ARAH_SUDUT[arah] ?? 0, outW * 0.13);
      onChange?.(cv.toDataURL('image/jpeg', 0.9), { arrow: withArrow ? arah : '' });
    }, 250);
    return () => clearTimeout(t);
  }, [img, crop, arrow, arah, arrowEnabled, onChange]);

  const toImage = (e) => {
    const cv = canvasRef.current;
    const r = cv.getBoundingClientRect();
    const s = img.naturalWidth / r.width;
    return { x: (e.clientX - r.left) * s, y: (e.clientY - r.top) * s };
  };

  const onPointerDown = (e) => {
    if (!img || disabled) return;
    const p = toImage(e);
    if (activeTool === 'arrow') {
      if (p.x >= crop.x && p.x <= crop.x + crop.w && p.y >= crop.y && p.y <= crop.y + crop.h) {
        setArrow({ fx: (p.x - crop.x) / crop.w, fy: (p.y - crop.y) / crop.h });
      }
      return;
    }
    const handle = (img.naturalWidth / canvasRef.current.getBoundingClientRect().width) * 18;
    const onCorner = Math.abs(p.x - (crop.x + crop.w)) < handle && Math.abs(p.y - (crop.y + crop.h)) < handle;
    const inside = p.x >= crop.x && p.x <= crop.x + crop.w && p.y >= crop.y && p.y <= crop.y + crop.h;
    if (!onCorner && !inside) return;
    dragRef.current = { mode: onCorner ? 'resize' : 'move', start: p, crop: { ...crop } };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const p = toImage(e);
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    const next = d.mode === 'move'
      ? { ...d.crop, x: d.crop.x + dx, y: d.crop.y + dy }
      : { ...d.crop, w: Math.max(d.crop.w + dx, (d.crop.h + dy) * RATIO) };
    setCrop(clampCrop(next, img.naturalWidth, img.naturalHeight));
  };

  const onPointerUp = () => {
    if (dragRef.current && crop && img) {
      const saved = { x: crop.x / img.naturalWidth, y: crop.y / img.naturalHeight, w: crop.w / img.naturalWidth };
      localStorage.setItem(CROP_KEY, JSON.stringify(saved));
      setHasSaved(true);
    }
    dragRef.current = null;
  };

  const useLastCrop = () => {
    const s = readSavedCrop();
    if (!s || !img) return;
    setCrop(clampCrop({ x: s.x * img.naturalWidth, y: s.y * img.naturalHeight, w: s.w * img.naturalWidth, h: 0 }, img.naturalWidth, img.naturalHeight));
  };

  const reset = () => {
    setImg(null);
    setCrop(null);
    setArrow(null);
    onChange?.(null, { arrow: '' });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" icon="fas fa-upload" onClick={() => fileRef.current?.click()} disabled={disabled}>
          {img ? 'Ganti Gambar' : 'Unggah Screenshot'}
        </Button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
          onChange={(e) => { loadFile(e.target.files?.[0]); e.target.value = ''; }} />
        <span className="text-xs text-slate-500">atau tekan <kbd className="rounded border border-[#E6E7E8] bg-[#F5F7FA] px-1.5 font-mono text-[11px]">Ctrl+V</kbd> untuk menempel screenshot</span>
        {img && (
          <>
            <Button variant="secondary" size="sm" icon="fas fa-crop-alt" onClick={useLastCrop} disabled={!hasSaved || disabled}>
              Pakai potongan terakhir
            </Button>
            <Button variant="ghost" size="sm" icon="fas fa-expand" onClick={() => setCrop(fullCrop(img.naturalWidth, img.naturalHeight))} disabled={disabled}>
              Seluruh gambar
            </Button>
            <Button variant="ghost" size="sm" icon="fas fa-times" onClick={reset} disabled={disabled}>Hapus</Button>
          </>
        )}
      </div>

      {error && <p className="text-xs font-semibold text-[#DD101A]">{error}</p>}

      {img ? (
        <div className="space-y-2">
          {arrowEnabled && (
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedTabs
                size="sm"
                value={tool}
                onChange={setTool}
                items={[
                  { id: 'crop', label: 'Atur potongan', icon: 'fas fa-crop-alt' },
                  { id: 'arrow', label: 'Taruh panah', icon: 'fas fa-location-arrow' },
                ]}
              />
              <span className="text-xs text-slate-500">
                {!arah ? 'Pilih arah gerak awan dulu agar panah dapat digambar.'
                  : tool === 'arrow' ? `Klik di dalam bingkai untuk menaruh pangkal panah (awan dari ${arah}).`
                    : arrow ? 'Panah sudah ditaruh.' : 'Belum ada panah.'}
              </span>
              {arrow && <Button variant="ghost" size="sm" icon="fas fa-eraser" onClick={() => setArrow(null)}>Hapus panah</Button>}
            </div>
          )}
          <div ref={wrapRef} className="w-full overflow-hidden rounded-xl border border-[#E6E7E8] bg-[#F5F7FA]">
            <canvas
              ref={canvasRef}
              className={`block w-full touch-none ${activeTool === 'arrow' ? 'cursor-crosshair' : 'cursor-move'}`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              aria-label="Editor potongan citra radar"
            />
          </div>
          <p className="text-xs text-slate-500">Geser bingkai kuning untuk memindah, tarik sudut kanan bawah untuk mengubah ukuran (rasio 4:3).</p>
        </div>
      ) : existingUrl ? (
        <div className="space-y-1">
          <img src={existingUrl} alt="Citra radar tersimpan" className="max-h-72 rounded-xl border border-[#E6E7E8]" />
          <p className="text-xs text-slate-500">Citra radar tersimpan dipakai. Unggah/tempel gambar baru untuk menggantinya.</p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={disabled}
          className="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#E6E7E8] text-slate-500 hover:border-[#1A499A]/40 hover:text-[#1A499A]"
        >
          <i className="fas fa-satellite-dish text-2xl" aria-hidden="true" />
          <span className="font-display text-sm font-semibold">Tempel (Ctrl+V) atau klik untuk unggah screenshot radar</span>
        </button>
      )}
    </div>
  );
}
