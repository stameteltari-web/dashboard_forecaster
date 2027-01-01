import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarRange, Save, Undo2 } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { useFormSession } from '@/hooks/useFormSession';
import { namaBulan } from '@/utils/prakicuHelpers';
import { batasKirim, bulanSebelum } from '@/utils/climatHelpers';
import { Badge, Button, SegmentedTabs, SessionBanner } from '@/components/form';
import BulanPicker from '@/components/prakicu/BulanPicker';
import SandiTab from '@/components/climat/SandiTab';
import HarianTab from '@/components/climat/HarianTab';
import NormalTab from '@/components/climat/NormalTab';
import PetugasTab from '@/components/climat/PetugasTab';

const DRAF_KOSONG = { koreksi: {}, koreksiBulanan: {}, opsi: {} };
const isi = ({ koreksi, koreksiBulanan, opsi }) => ({ koreksi, koreksiBulanan, opsi });

function BatasKirim({ bulan }) {
  const batas = batasKirim(bulan);
  const lewat = batas < new Date();
  const teks = batas.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Makassar' });
  return <Badge tone={lewat ? 'neutral' : 'info'}>{lewat ? 'Batas kirim sudah lewat' : 'Batas kirim'}: {teks}, 11.00 WITA</Badge>;
}

/** Sandi CLIMAT bulanan dari data BMKGSoft: unggah, koreksi, sandi, data normal, dan petugas pengisi. */
export default function ClimatPage() {
  const { showToast } = useToast();
  const [options, setOptions] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('sandi');
  const [bulan, setBulan] = useState(null);
  const [lap, setLap] = useState(null);
  const [hasil, setHasil] = useState(null);
  const [draf, setDrafAsli] = useState(DRAF_KOSONG);
  const [berubah, setBerubah] = useState(false);
  const [menghitung, setMenghitung] = useState(false);
  const [proses, setProses] = useState(''); // 'simpan' | 'unggah'
  const pulihRef = useRef(null); // draf browser yang menunggu laporan bulannya dimuat
  const urutRef = useRef(0);

  const bisaIsi = Boolean(options?.canEdit && lap && !proses);
  const setDraf = useCallback((fn) => { setDrafAsli(fn); setBerubah(true); setMenghitung(true); }, []);

  const session = useFormSession({
    formId: 'climat',
    enabled: Boolean(berubah && lap),
    snapshot: { bulan, versi: lap?.versi, draf },
    onRestore: (d) => { pulihRef.current = d; if (d.bulan) setBulan(d.bulan); },
  });

  useEffect(() => {
    api.getClimatOptions()
      .then((res) => { setOptions(res); setBulan((b) => b || bulanSebelum(res.bulanIni)); })
      .catch((err) => setError(err.message || 'Gagal memuat halaman.'));
  }, []);

  /** Pakai laporan dari server; draf dibuang kecuali diminta dipertahankan. */
  const terima = useCallback((res, drafTetap) => {
    setLap(res);
    setHasil(res.hasil);
    setDrafAsli(drafTetap || isi(res));
    setBerubah(Boolean(drafTetap));
    setMenghitung(Boolean(drafTetap));
    setError('');
  }, []);

  const muat = useCallback(async (b) => {
    const urut = ++urutRef.current;
    setLap(null);
    try {
      const res = await api.getClimat(b);
      if (urut !== urutRef.current) return;
      const simpanan = pulihRef.current;
      pulihRef.current = null;
      const cocok = simpanan?.bulan === b && simpanan.versi === res.versi && res.versi !== undefined;
      if (simpanan?.bulan === b && !cocok) showToast('Draf lama tidak dipakai karena laporan ini sudah disimpan lagi setelahnya.', 'error');
      terima(res, cocok ? simpanan.draf : null);
    } catch (err) {
      if (urut === urutRef.current) setError(err.message || 'Gagal memuat laporan.');
    }
  }, [showToast, terima]);
  const ready = options?.ready;
  useEffect(() => { if (ready && bulan) muat(bulan); }, [ready, bulan, muat]);

  // Hitung ulang di server setelah koreksi berhenti diketik
  useEffect(() => {
    if (!berubah || !lap) return undefined;
    let batal = false;
    const t = setTimeout(async () => {
      try {
        const res = await api.hitungClimat(lap.bulan, draf);
        if (!batal) setHasil(res.hasil);
      } catch (err) {
        if (!batal) showToast(err.message || 'Gagal menghitung ulang.', 'error');
      } finally {
        if (!batal) setMenghitung(false);
      }
    }, 350);
    return () => { batal = true; clearTimeout(t); };
  }, [draf, berubah, lap, showToast]);

  const gantiBulan = (b) => {
    if (b === bulan) return;
    if (berubah && !window.confirm('Perubahan yang belum disimpan akan dibuang. Pindah bulan?')) return;
    session.clearSession();
    setBerubah(false);
    setBulan(b);
  };
  const buang = () => { session.clearSession(); terima(lap); };

  const kirim = async (nama, fn) => {
    setProses(nama);
    try {
      await fn();
    } catch (err) {
      showToast(err.message || 'Permintaan gagal.', 'error');
    } finally {
      setProses('');
    }
  };
  const simpan = () => kirim('simpan', async () => {
    const res = await api.saveClimat(lap.bulan, { versi: lap.versi, ...draf });
    session.clearSession();
    terima(res);
    showToast(`Laporan CLIMAT ${namaBulan(lap.bulan)} disimpan.`, 'success');
  });
  const unggah = (files) => files.length && kirim('unggah', async () => {
    const res = await api.unggahClimat(lap.bulan, files, lap.versi);
    terima(res, berubah ? draf : null);
    const { masuk, diganti, diluar } = res.unggah;
    showToast(`${masuk} jam data disimpan${diganti ? `, ${diganti} di antaranya mengganti nilai lama` : ''}${diluar ? `. ${diluar} jam di luar bulan ini dilewati` : ''}.`, 'success');
  });
  /** Data normal berubah: hitung ulang tanpa membuang draf. */
  const segarkan = async () => {
    try {
      setHasil((await api.hitungClimat(lap.bulan, draf)).hasil);
    } catch (err) {
      showToast(err.message || 'Gagal menghitung ulang.', 'error');
    }
  };

  const adaData = hasil?.kelengkapan.bulan.ada > 0;
  const tabs = [
    { id: 'sandi', label: 'Sandi' }, { id: 'harian', label: 'Data Harian' }, { id: 'normal', label: 'Data Normal' },
    ...(options?.isAdmin ? [{ id: 'petugas', label: 'Petugas' }] : []),
  ];
  const props = { options, bulan: lap?.bulan, hasil, draf, setDraf, bisaIsi };

  return (
    <div className="w-full px-3 sm:px-4 mt-4 pb-24 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="hidden sm:flex w-11 h-11 rounded-xl bg-[#1A499A]/10 text-[#1A499A] items-center justify-center shrink-0"><CalendarRange size={22} aria-hidden="true" /></span>
          <div>
            <h1 className="font-display text-xl font-semibold text-[#182168]">CLIMAT</h1>
            <p className="text-[13px] text-slate-600">Sandi data iklim bulanan dari pengamatan sinoptik</p>
          </div>
        </div>
        {options?.ready && <SegmentedTabs items={tabs} value={tab} onChange={setTab} />}
      </header>

      {error && <p role="alert" className="rounded-xl border border-[#DD101A]/30 bg-[#DD101A]/5 px-4 py-3 text-sm font-semibold text-[#DD101A]">{error}</p>}
      {!error && !options && <p className="text-sm text-slate-600" aria-live="polite">Memuat…</p>}
      {options && !options.ready && <p role="status" className="rounded-xl border border-[#FAC016]/50 bg-[#FAC016]/10 px-4 py-3 text-sm text-[#7a5a00]">Tabel untuk halaman ini belum dibuat. Admin perlu menjalankan migration 043 di server.</p>}

      {options?.ready && bulan && tab !== 'petugas' && (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-[#E6E7E8] bg-white px-4 py-2.5 shadow-sm">
            <BulanPicker value={bulan} onChange={gantiBulan} max={options.bulanIni} tahunAwal={1991} />
            <BatasKirim bulan={bulan} />
            {lap?.updatedAt && <span className="text-[13px] text-slate-600">Disimpan {lap.updatedBy}, {new Date(lap.updatedAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Makassar' })} WITA</span>}
            {options.canEdit ? (
              <div className="ml-auto flex gap-2">
                {berubah && <Button size="sm" variant="ghost" icon={Undo2} disabled={Boolean(proses)} onClick={() => window.confirm('Buang perubahan yang belum disimpan?') && buang()}>Batalkan</Button>}
                <Button size="sm" variant="success" icon={Save} loading={proses === 'simpan'} disabled={!berubah || !lap || proses === 'unggah'} onClick={simpan}>Simpan Laporan</Button>
              </div>
            ) : <span className="ml-auto text-[13px] text-slate-600">Hanya baca. Diisi oleh {options.petugas.length ? options.petugas.map((p) => p.name).join(', ') : 'admin'}.</span>}
          </div>
          <SessionBanner restoredAt={berubah ? session.restoredAt : null} label={`CLIMAT ${namaBulan(bulan)}`} onReset={buang} />
          {!lap && !error && <p className="text-sm text-slate-600" aria-live="polite">Memuat laporan…</p>}
          {lap && tab === 'sandi' && <SandiTab {...props} belumDisimpan={berubah} menghitung={menghitung} mengunggah={proses === 'unggah'} onUnggah={unggah} />}
          {lap && tab === 'harian' && (adaData ? <HarianTab {...props} /> : <p className="text-sm text-slate-600">Unggah data BMKGSoft dulu di tab Sandi.</p>)}
          {lap && tab === 'normal' && <NormalTab key={lap.bulan.slice(5)} {...props} onTersimpan={segarkan} />}
        </>
      )}
      {options?.ready && options.isAdmin && tab === 'petugas' && <PetugasTab onTersimpan={(petugas) => setOptions((o) => ({ ...o, petugas }))} />}
    </div>
  );
}
