import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Crop, Maximize2, X } from 'lucide-react';
import { Button, SegmentedTabs } from '@/components/form';
import {
  adalahPenuh, bacaPosisi, eksporPotongan, geserSisi, kotakDariSudut, kotakPenuh, pasRasio, pindahKotak, simpanPosisi,
} from '@/utils/imageCrop';

const RASIO = { bebas: null, lebar: 2, standar: 4 / 3 };
const PILIHAN = [
  { id: 'lebar', label: 'Lebar 2:1' },
  { id: 'standar', label: '4:3' },
  { id: 'bebas', label: 'Bebas' },
];
const SUDUT = [['nw', 0, 0], ['ne', 1, 0], ['sw', 0, 1], ['se', 1, 1]];
const SISI = [['n', 0.5, 0], ['s', 0.5, 1], ['w', 0, 0.5], ['e', 1, 0.5]];
const TIPE_UNGGAH = ['image/png', 'image/jpeg', 'image/webp']; // selain ini (GIF) diubah ke PNG
const LEBAR_TAJAM = 500; // di bawah ini hasil tampak buram di kotak gambar infografis

/**
 * Potong gambar sebelum diunggah. source: File atau URL gambar se-origin/data URI.
 * onDone(file) boleh async; galatnya ditampilkan di sini dan dialog tetap terbuka.
 */
export default function ImageCropper({ source, title, memoryKey, maxBytes, onCancel, onDone }) {
  const [src, setSrc] = useState('');
  const [img, setImg] = useState(null); // ukuran asli { w, h }
  const [kotak, setKotak] = useState(null);
  const [mode, setMode] = useState('lebar');
  const [diingat, setDiingat] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const imgRef = useRef(null);
  const areaRef = useRef(null);
  const seret = useRef(null);

  useEffect(() => {
    if (typeof source === 'string') { setSrc(source); return undefined; }
    const url = URL.createObjectURL(source);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [source]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);

  const handleLoad = (e) => {
    const ukuran = { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight };
    const lama = bacaPosisi(memoryKey, ukuran);
    setImg(ukuran);
    setKotak(lama ? lama.kotak : kotakPenuh(ukuran));
    if (lama) setMode(PILIHAN.some((p) => p.id === lama.rasio) ? lama.rasio : 'bebas');
    setDiingat(Boolean(lama));
    areaRef.current?.focus();
  };

  const titik = (e) => {
    const r = imgRef.current.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const py = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    return { x: px * img.w, y: py * img.h };
  };

  const mulai = (e) => {
    if (!img || busy || e.button) return;
    const p = titik(e);
    const pegangan = e.target.dataset?.pegangan;
    const diDalam = p.x >= kotak.x && p.x <= kotak.x + kotak.w && p.y >= kotak.y && p.y <= kotak.y + kotak.h;
    if (pegangan && pegangan.length === 2) {
      seret.current = {
        jenis: 'sudut',
        sudut: { x: pegangan[1] === 'w' ? kotak.x + kotak.w : kotak.x, y: pegangan[0] === 'n' ? kotak.y + kotak.h : kotak.y },
      };
    } else if (pegangan) {
      seret.current = { jenis: 'sisi', sisi: pegangan };
    } else if (diDalam && !adalahPenuh(kotak, img)) {
      seret.current = { jenis: 'pindah', dari: p, kotak };
    } else {
      // Menyeret di luar kotak (atau saat seluruh gambar terpilih) membuat kotak baru.
      seret.current = { jenis: 'baru', sudut: p };
    }
    areaRef.current.setPointerCapture(e.pointerId);
  };

  const gerak = (e) => {
    const s = seret.current;
    if (!s) return;
    const p = titik(e);
    if (s.jenis === 'baru') {
      // Klik tanpa menyeret tidak mengubah pilihan.
      if (Math.hypot(p.x - s.sudut.x, p.y - s.sudut.y) < img.w * 0.01) return;
      s.jenis = 'sudut';
    }
    setDiingat(false);
    if (s.jenis === 'pindah') setKotak(pindahKotak(s.kotak, p.x - s.dari.x, p.y - s.dari.y, img));
    else if (s.jenis === 'sisi') setKotak((k) => geserSisi(k, s.sisi, p, img));
    else setKotak(kotakDariSudut(s.sudut, p, RASIO[mode], img));
  };

  const selesai = () => { seret.current = null; };

  const handlePanah = (e) => {
    const arah = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!arah || !img) return;
    e.preventDefault();
    const langkah = img.w * (e.shiftKey ? 0.05 : 0.005);
    setKotak((k) => pindahKotak(k, arah[0] * langkah, arah[1] * langkah, img));
  };

  const gantiRasio = (id) => {
    setMode(id);
    // Selama seluruh gambar terpilih, rasio baru berlaku pada kotak berikutnya.
    if (!adalahPenuh(kotak, img)) setKotak((k) => pasRasio(k, RASIO[id], img));
  };

  const penuh = !img || adalahPenuh(kotak, img);
  const ulang = typeof source === 'string'; // gambar yang sudah dipakai: mengunggahnya utuh tidak mengubah apa pun

  const handlePakai = async () => {
    setBusy(true);
    setError('');
    try {
      // Tanpa potongan, file asli dikirim apa adanya bila ukurannya memenuhi batas.
      const utuh = penuh && source instanceof File && source.size <= maxBytes && TIPE_UNGGAH.includes(source.type);
      await onDone(utuh ? source : await eksporPotongan(imgRef.current, kotak, maxBytes));
      simpanPosisi(memoryKey, img, kotak, mode);
    } catch (err) {
      setError(err.message || 'Gagal memproses gambar.');
      setBusy(false);
    }
  };

  const persen = (k) => ({ left: `${(k.x / img.w) * 100}%`, top: `${(k.y / img.h) * 100}%`, width: `${(k.w / img.w) * 100}%`, height: `${(k.h / img.h) * 100}%` });

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-950/75 flex items-center justify-center p-2 sm:p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="potong-judul" className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-[#E6E7E8] flex items-center justify-between gap-3">
          <div>
            <h3 id="potong-judul" className="text-base font-semibold text-[#182168]">Potong gambar: {title}</h3>
            <p className="text-xs text-slate-600">Seret di atas gambar untuk memilih bagian yang dipakai, misalnya wilayah NTT. Geser kotaknya atau tarik sudutnya untuk menyesuaikan.</p>
          </div>
          <button type="button" onClick={onCancel} disabled={busy} aria-label="Tutup" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"><X size={18} /></button>
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_260px]">
          <div className="flex items-center justify-center bg-[#F5F7FA] rounded-xl border border-[#E6E7E8] p-3 min-h-48">
            <div
              ref={areaRef}
              tabIndex={0}
              aria-label="Area potong. Tombol panah menggeser kotak."
              onPointerDown={mulai}
              onPointerMove={gerak}
              onPointerUp={selesai}
              onPointerCancel={selesai}
              onKeyDown={handlePanah}
              className="relative inline-block overflow-hidden select-none touch-none cursor-crosshair outline-none"
            >
              {src && (
                <img
                  ref={imgRef}
                  src={src}
                  alt=""
                  draggable={false}
                  onLoad={handleLoad}
                  onError={() => setError('Gambar tidak bisa dibuka. Pilih file lain.')}
                  className="block max-w-full max-h-[60vh] pointer-events-none"
                />
              )}
              {img && (
                <div
                  className={`absolute border-2 border-[#FAC016] shadow-[0_0_0_9999px_rgba(15,23,42,0.55)] ${penuh ? 'pointer-events-none' : 'cursor-move'}`}
                  style={persen(kotak)}
                >
                  {!penuh && [...SUDUT, ...(mode === 'bebas' ? SISI : [])].map(([id, x, y]) => (
                    <span
                      key={id}
                      data-pegangan={id}
                      className="absolute w-4 h-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FAC016] border-2 border-[#182168]"
                      style={{ left: `${x * 100}%`, top: `${y * 100}%`, cursor: id.length === 2 ? `${id}-resize` : x === 0.5 ? 'ns-resize' : 'ew-resize' }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <p className="font-display text-xs font-semibold text-slate-600 mb-1.5">Bentuk potongan</p>
              <SegmentedTabs size="sm" items={PILIHAN} value={mode} onChange={gantiRasio} />
            </div>
            {img && (
              <div>
                <p className="font-display text-xs font-semibold text-slate-600 mb-1.5">Hasil</p>
                <div className="rounded-xl border border-[#E6E7E8] bg-[#F5F7FA] h-[130px] flex items-center justify-center overflow-hidden">
                  <Pratinjau src={src} img={img} kotak={kotak} />
                </div>
                <p className="mt-1.5 text-xs text-slate-600">{Math.round(kotak.w)} × {Math.round(kotak.h)} piksel</p>
                {kotak.w < LEBAR_TAJAM && (
                  <p className="mt-1 text-xs font-semibold text-[#7a5a00]">Hasilnya bisa tampak buram. Bila ada, pakai gambar asli yang lebih besar.</p>
                )}
              </div>
            )}
            {diingat && <p className="text-xs text-[#1A499A] font-semibold">Memakai posisi potong terakhir. Periksa dulu sebelum mengunggah.</p>}
            <Button variant="secondary" size="sm" icon={Maximize2} disabled={penuh || busy} onClick={() => { setKotak(kotakPenuh(img)); setDiingat(false); }}>
              Pakai seluruh gambar
            </Button>
            {error && <p role="alert" className="text-xs font-semibold text-[#DD101A]">{error}</p>}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[#E6E7E8] flex justify-end gap-2">
          <Button variant="ghost" size="sm" disabled={busy} onClick={onCancel}>Batal</Button>
          <Button variant="success" size="sm" icon={Crop} loading={busy} disabled={!img || (ulang && penuh)} onClick={handlePakai}>
            {penuh && !ulang ? 'Unggah tanpa dipotong' : 'Potong & Unggah'}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Isi kotak potong, diperbesar sampai pas di bidang 236 × 118 px. */
function Pratinjau({ src, img, kotak }) {
  const skala = Math.min(236 / kotak.w, 118 / kotak.h);
  return (
    <div className="relative overflow-hidden shrink-0" style={{ width: kotak.w * skala, height: kotak.h * skala }}>
      <img src={src} alt="Hasil potongan" draggable={false} className="absolute max-w-none" style={{ width: img.w * skala, height: img.h * skala, left: -kotak.x * skala, top: -kotak.y * skala }} />
    </div>
  );
}
