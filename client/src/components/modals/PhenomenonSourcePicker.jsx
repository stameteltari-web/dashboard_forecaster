import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import api from '@/api/client';
import { Button } from '@/components/form';

const formatWaktu = (iso) => `${new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' })} WITA`;
const hariIni = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' });

/**
 * Pilihan gambar fenomena dari sumber resmi. onPick(file, kunci) menerima gambar utuh untuk dipotong;
 * belum ada yang tersimpan sampai petugas mengunggah hasilnya.
 */
export default function PhenomenonSourcePicker({ item, productType, tglId, onPick, onClose }) {
  const [data, setData] = useState(null); // { items, catatan }
  const [error, setError] = useState('');
  const [muat, setMuat] = useState(0);
  const [dipilih, setDipilih] = useState('');

  useEffect(() => {
    let aktif = true;
    setData(null);
    setError('');
    api.getPhenomenonSources({ type: productType, phenomenonId: item.id })
      .then((res) => aktif && setData(res))
      .catch((err) => aktif && setError(err.message || 'Gagal memuat sumber gambar'));
    return () => { aktif = false; };
  }, [item.id, productType, muat]);

  const params = (s) => ({ type: productType, phenomenonId: item.id, id: s.id });

  const pilih = async (s) => {
    setDipilih(s.id);
    setError('');
    try {
      const { blob } = await api.getPhenomenonSourceImage(params(s));
      onPick(new File([blob], s.id, { type: blob.type }), s.kunci);
    } catch (err) {
      setError(err.message || 'Gambar gagal diambil');
    } finally {
      setDipilih('');
    }
  };

  return (
    <section aria-label={`Sumber gambar ${item.label}`} className="basis-full rounded-xl border border-[#1A499A]/20 bg-white p-3 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-slate-600">
          Pilih satu gambar untuk dipotong. Belum ada yang tersimpan sampai Anda mengunggahnya.
          {tglId !== hariIni() && <strong className="block text-[#7a5a00]">Gambar di sini selalu yang terbaru, bukan untuk tanggal infografis ini.</strong>}
        </p>
        <button type="button" onClick={onClose} aria-label="Tutup sumber gambar" className="p-1 rounded-lg text-slate-500 hover:bg-slate-100"><X size={16} /></button>
      </div>

      {!data && !error && <p role="status" className="py-4 text-center text-xs font-semibold text-slate-500">Mengambil gambar dari sumber…</p>}

      {data?.items.length > 0 && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {data.items.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => pilih(s)}
                disabled={Boolean(dipilih)}
                className="w-full h-full text-left rounded-lg border border-[#E6E7E8] p-2 hover:border-[#1A499A] focus:outline-none focus:ring-2 focus:ring-[#1A499A]/30 disabled:opacity-60"
              >
                <img src={api.phenomenonSourceUrl(params(s))} alt="" className="w-full h-28 object-contain rounded bg-[#F5F7FA]" />
                <span className="mt-1.5 block text-xs font-semibold text-[#182168]">{dipilih === s.id ? 'Membuka…' : s.label}</span>
                <span className="block text-xs text-slate-600">{s.sumber}</span>
                {s.waktu && <span className="block text-xs text-slate-600">{formatWaktu(s.waktu)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {data?.catatan && <p className="text-xs font-semibold text-[#7a5a00]">{data.catatan}</p>}
      {error && <p role="alert" className="text-xs font-semibold text-[#DD101A]">{error}</p>}
      {(error || data?.catatan) && <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => setMuat((n) => n + 1)}>Coba lagi</Button>}
    </section>
  );
}
