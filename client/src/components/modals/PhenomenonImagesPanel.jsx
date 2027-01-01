import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, CloudDownload, Crop, ImagePlus, RefreshCw, SkipForward, Trash2, Upload } from 'lucide-react';
import api from '@/api/client';
import { Button } from '@/components/form';
import PhenomenonSourcePicker from '@/components/modals/PhenomenonSourcePicker';
import ImageCropper from '@/components/shared/ImageCropper';
import { useToast } from '@/context/ToastContext';

const MAX_UNGGAH = 2 * 1024 * 1024; // batas server
const MAX_ASLI = 20 * 1024 * 1024; // file asli sebelum dipotong
const TIPE = ['image/png', 'image/jpeg', 'image/webp'];

/**
 * Gambar fenomena (slide Dinamika): ambil dari sumber resmi atau pilih file, potong, lalu unggah.
 * edit = false: muncul sendiri bila gambarnya belum ada. edit = true: dibuka dari tombol Gambar Fenomena
 * untuk memotong ulang, mengganti, atau menghapus. items: [{ id, label, reason?, pointText?, src?, uploaded? }].
 */
export default function PhenomenonImagesPanel({ items, edit = false, productType, tglId, onRerender, onSkip }) {
  const { showToast } = useToast();
  const [potong, setPotong] = useState(null); // { item, source, kunci }
  const [ubahan, setUbahan] = useState({}); // { id: File hasil unggahan, atau null bila dihapus }
  const [sumberUntuk, setSumberUntuk] = useState('');
  const [menghapus, setMenghapus] = useState('');

  const pilihFile = (item, e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // file yang sama bisa dipilih lagi
    if (!file) return;
    if (!TIPE.includes(file.type)) { showToast('Format gambar harus PNG, JPG, atau WEBP', 'error'); return; }
    if (file.size > MAX_ASLI) { showToast('Ukuran gambar maksimal 20 MB', 'error'); return; }
    setPotong({ item, source: file, kunci: item.id });
  };

  const handleUnggah = async (file) => {
    const { item } = potong;
    await api.uploadInfographicImage({ type: productType, tglId, phenomenonId: item.id, file });
    setUbahan((prev) => ({ ...prev, [item.id]: file }));
    setPotong(null);
    setSumberUntuk('');
  };

  const handleHapus = async (item) => {
    if (!window.confirm(`Hapus gambar ${item.label} untuk infografis tanggal ini?`)) return;
    setMenghapus(item.id);
    try {
      await api.deletePhenomenonImage({ type: productType, tglId, phenomenonId: item.id });
      setUbahan((prev) => ({ ...prev, [item.id]: null }));
    } catch (err) {
      showToast(err.message || 'Gagal menghapus gambar', 'error');
    } finally {
      setMenghapus('');
    }
  };

  // Panel edit: menghapus pun perlu infografis dibuat ulang. Panel awal: perlu ada gambar yang terunggah.
  const adaUbahan = edit ? Object.keys(ubahan).length > 0 : Object.values(ubahan).some(Boolean);

  return (
    <div className="w-full max-w-2xl m-auto bg-white rounded-2xl border border-[#E6E7E8] shadow-sm p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#FAC016]/25 flex items-center justify-center shrink-0">
          <ImagePlus size={18} className="text-[#7a5a00]" />
        </div>
        <div>
          <h4 className="text-base font-semibold text-[#182168]">{edit ? 'Gambar fenomena' : 'Gambar fenomena belum tersedia'}</h4>
          <p className="text-xs text-slate-600 mt-0.5">
            {edit
              ? 'Potong ulang, ganti, atau hapus gambar yang dipakai. Berlaku untuk semua infografis tanggal ini.'
              : 'Dinamika atmosfer menyebut fenomena berikut, tetapi gambarnya kosong atau gagal diambil. Ambil dari sumber resmi atau unggah sendiri (PNG/JPG/WEBP), potong bagian yang dipakai, lalu buat infografis. Bisa juga lanjut tanpa gambar.'}
          </p>
        </div>
      </div>

      <ul className="space-y-3">
        {items.map((item) => {
          const diubah = item.id in ubahan;
          const baru = ubahan[item.id];
          const sumber = diubah ? baru : item.src;
          const bisaDihapus = diubah ? Boolean(baru) : item.uploaded;
          const terbuka = sumberUntuk === item.id;
          return (
            <li key={item.id} className="rounded-xl border border-[#E6E7E8] bg-[#F5F7FA] p-3 flex flex-wrap items-center gap-3">
              {sumber && <Cuplikan source={sumber} label={item.label} />}
              <div className="flex-1 min-w-48 space-y-1">
                <p className="text-sm font-semibold text-[#1A499A]">{item.label}</p>
                {baru && <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#3f7a2c]"><CheckCircle2 size={13} /> Terunggah</p>}
                {diubah && !baru && <p className="text-xs font-semibold text-[#7a5a00]">Gambar dihapus</p>}
                {!diubah && item.reason && <p className="text-xs font-semibold text-[#7a5a00]">{item.reason}</p>}
                {item.pointText && <p className="text-xs text-slate-600 line-clamp-2">&ldquo;{item.pointText}&rdquo;</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {sumber && (
                  <Button variant="primary" size="sm" icon={Crop} onClick={() => setPotong({ item, source: sumber, kunci: item.id })}>Potong</Button>
                )}
                <Button variant={sumber ? 'secondary' : 'primary'} size="sm" icon={CloudDownload} aria-expanded={terbuka} onClick={() => setSumberUntuk(terbuka ? '' : item.id)}>
                  Ambil gambar
                </Button>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#1A499A]/30 bg-white text-[#1A499A] text-xs font-semibold font-display cursor-pointer hover:bg-[#1A499A]/5 focus-within:ring-2 focus-within:ring-[#1A499A]/30">
                  <Upload size={14} aria-hidden="true" /> Unggah file
                  <input type="file" accept={TIPE.join(',')} aria-label={`Gambar ${item.label}`} className="sr-only" onChange={(e) => pilihFile(item, e)} />
                </label>
                {bisaDihapus && (
                  <Button variant="ghost" size="sm" icon={Trash2} className="text-[#DD101A]!" loading={menghapus === item.id} onClick={() => handleHapus(item)}>Hapus</Button>
                )}
              </div>
              {terbuka && (
                <PhenomenonSourcePicker
                  item={item}
                  productType={productType}
                  tglId={tglId}
                  onPick={(file, kunci) => setPotong({ item, source: file, kunci: `${item.id}-${kunci}` })}
                  onClose={() => setSumberUntuk('')}
                />
              )}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <Button variant="ghost" size="sm" icon={edit ? ArrowLeft : SkipForward} onClick={edit && adaUbahan ? onRerender : onSkip}>{edit ? 'Kembali' : 'Lanjut tanpa gambar'}</Button>
        <Button variant="success" size="sm" icon={RefreshCw} disabled={!adaUbahan} onClick={onRerender}>{edit ? 'Buat Ulang Infografis' : 'Buat Infografis'}</Button>
      </div>

      {potong && (
        <ImageCropper
          source={potong.source}
          title={potong.item.label}
          memoryKey={potong.kunci}
          maxBytes={MAX_UNGGAH}
          onCancel={() => setPotong(null)}
          onDone={handleUnggah}
        />
      )}
    </div>
  );
}

function Cuplikan({ source, label }) {
  const url = typeof source === 'string' ? source : undefined;
  const ref = (el) => {
    if (!el || url) return undefined;
    const objectUrl = URL.createObjectURL(source);
    el.src = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  };
  return <img ref={ref} src={url} alt={`Gambar ${label}`} className="w-28 h-16 object-contain rounded-lg border border-[#E6E7E8] bg-white" />;
}
