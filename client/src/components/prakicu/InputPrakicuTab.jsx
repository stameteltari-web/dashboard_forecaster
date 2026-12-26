import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CalendarDays, CloudSun, Lock, Save, Trash2, Undo2, Upload } from 'lucide-react';
import api from '@/api/client';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useFormSession } from '@/hooks/useFormSession';
import { resolveDefaultForecasterName } from '@/utils/forecasterDefault';
import { bacaIkonDariBerkas } from '@/utils/prakicuIkon';
import { cariForecaster, cuacaHujan, hariDalamBulan, prakiraanHujan, tanggalPendek } from '@/utils/prakicuHelpers';
import { Badge, Button, Field, FormCard, SessionBanner, fieldClass } from '@/components/form';
import BulanPicker from './BulanPicker';

const MAX_BYTES = 5 * 1024 * 1024;
const jumlahTerisi = (data, periode) => Object.values(data).filter((r) => periode.every((p) => r?.[p.id])).length;

export default function InputPrakicuTab({ month, setMonth, options }) {
  const { showToast } = useToast();
  const { forecasters } = useApp();
  const { user } = useAuth();
  const [tgl, setTgl] = useState(options.today);
  const [draf, setDraf] = useState(null); // { forecasterId, data, source }; null = tampilkan data tersimpan
  const [masalah, setMasalah] = useState([]);
  const [gambar, setGambar] = useState([]); // object URL, untuk pembanding saat memeriksa
  const [membaca, setMembaca] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [seret, setSeret] = useState(false);
  const [bulan, setBulan] = useState({ month: null, items: [], adaCh: [] });
  const fileRef = useRef(null);

  const session = useFormSession({
    formId: 'prakicu',
    enabled: Boolean(draf),
    snapshot: { tgl, draf },
    onRestore: (d) => {
      if (!d.draf) return;
      setTgl(d.tgl);
      setDraf(d.draf);
      setMonth(d.tgl.slice(0, 7));
    },
  });

  const muatBulan = useCallback(async (m) => {
    try {
      const res = await api.getPrakicuHarian(m);
      setBulan({ month: m, items: res.items, adaCh: res.adaCh });
    } catch (err) {
      showToast(err.message || 'Gagal memuat daftar prakicu.', 'error');
    }
  }, [showToast]);
  useEffect(() => { muatBulan(month); }, [month, muatBulan]);
  useEffect(() => () => gambar.forEach((u) => URL.revokeObjectURL(u)), [gambar]);

  const namaSaya = resolveDefaultForecasterName(user, forecasters);
  const idSaya = forecasters.find((f) => f.name === namaSaya)?.id ?? '';
  const tersimpan = bulan.month === tgl.slice(0, 7) ? bulan.items.find((i) => i.tgl === tgl) : null;
  const bawaan = tersimpan
    ? { forecasterId: tersimpan.forecasterId ?? '', data: tersimpan.data, source: tersimpan.source }
    : { forecasterId: idSaya, data: {}, source: 'manual' };
  const { forecasterId, data, source } = draf || bawaan;
  const terkunci = !options.canManage && bulan.month === tgl.slice(0, 7) && bulan.adaCh.includes(tgl);
  const lengkap = jumlahTerisi(data, options.periode);

  const buangDraf = () => {
    setDraf(null);
    setMasalah([]);
    setGambar([]);
    session.clearSession();
  };
  const bolehGanti = () => !draf || window.confirm('Isian yang belum disimpan akan diganti. Lanjutkan?');

  const gantiTanggal = (value) => {
    if (!value) return;
    setTgl(value);
    if (value.slice(0, 7) !== month) setMonth(value.slice(0, 7));
  };

  const buka = (item) => {
    if (!bolehGanti()) return;
    buangDraf();
    setTgl(item.tgl);
  };

  const bacaBerkas = async (list) => {
    const files = [...list];
    if (!files.length) return;
    const json = files.filter((f) => /\.json$/i.test(f.name));
    const images = files.filter((f) => /\.(jpe?g|png|webp)$/i.test(f.name));
    if (json.length + images.length !== files.length) return showToast('Pilih berkas JSON atau gambar JPG, PNG, WEBP.', 'error');
    if (json.length > 1 || images.length > 2 || (json.length && images.length)) return showToast('Pilih satu berkas JSON, atau paling banyak dua gambar untuk tanggal yang sama.', 'error');
    if (files.some((f) => f.size > MAX_BYTES)) return showToast('Ukuran berkas maksimal 5 MB.', 'error');
    if (!bolehGanti()) return undefined;
    setMembaca(true);
    try {
      const hasil = json.length ? await api.bacaPrakicuJson(await json[0].text()) : await api.bacaPrakicuGambar(images, await Promise.all(images.map(bacaIkonDariBerkas)));
      const pesan = [...hasil.masalah];
      let fcId = idSaya;
      setGambar(images.map((f) => URL.createObjectURL(f)));
      if (hasil.tgl) gantiTanggal(hasil.tgl);
      else pesan.push('Tanggal tidak terbaca. Pilih tanggal prakicu.');
      if (hasil.forecaster) {
        const fc = cariForecaster(hasil.forecaster, forecasters);
        fcId = fc ? fc.id : '';
        if (!fc) pesan.push(`Forecaster "${hasil.forecaster}" tidak ditemukan di daftar akun. Pilih forecaster.`);
      }
      setMasalah(pesan);
      setDraf({ forecasterId: fcId, data: hasil.data, source: json.length ? 'json' : 'gambar' });
      showToast(`${Object.keys(hasil.data).length} dari ${options.wilayah.length} lokasi terbaca. Periksa sebelum menyimpan.`, 'success');
    } catch (err) {
      showToast(err.message || 'Berkas tidak bisa dibaca.', 'error');
    } finally {
      setMembaca(false);
    }
    return undefined;
  };

  const ubah = (id, periode, value) => {
    setDraf({ forecasterId, source, data: { ...data, [id]: { ...data[id], [periode]: value } } });
  };

  const simpan = async () => {
    const kurang = options.wilayah.length - lengkap;
    if (kurang && !window.confirm(`${kurang} wilayah belum lengkap. Wilayah yang kosong tidak ikut diverifikasi.\n\nSimpan sekarang?`)) return;
    if (tersimpan && !window.confirm(`Prakicu ${tanggalPendek(tgl)} sudah tersimpan (${tersimpan.forecaster}). Ganti dengan isian ini?`)) return;
    setMenyimpan(true);
    try {
      await api.savePrakicuHarian({ tgl, forecasterId, data, source, timpa: Boolean(tersimpan) });
      await muatBulan(tgl.slice(0, 7));
      buangDraf();
      showToast(`Prakicu ${tanggalPendek(tgl)} tersimpan.`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan prakicu.', 'error');
      if (err.status === 409) muatBulan(tgl.slice(0, 7)); // sudah disimpan orang lain: tampilkan pemiliknya sebelum menimpa
    } finally {
      setMenyimpan(false);
    }
  };

  const hapus = async () => {
    if (!window.confirm(`Hapus prakicu ${tanggalPendek(tgl)} (${tersimpan.forecaster})? Data ini tidak bisa dikembalikan.`)) return;
    try {
      await api.deletePrakicuHarian(tgl);
      buangDraf();
      showToast(`Prakicu ${tanggalPendek(tgl)} dihapus.`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menghapus prakicu.', 'error');
    }
    muatBulan(tgl.slice(0, 7));
  };

  return (
    <div className="space-y-4">
      <SessionBanner restoredAt={session.restoredAt} label={`Prakicu ${tanggalPendek(tgl)}`} onReset={buangDraf} />

      <FormCard title="Prakicu tersimpan" subtitle="Pilih tanggal untuk membuka" icon={CalendarDays} actions={<BulanPicker value={month} onChange={setMonth} max={[options.today, tgl].sort()[1].slice(0, 7)} />}>
        <ul className="flex flex-wrap gap-1.5">
          {hariDalamBulan(month).map((t) => {
            const item = bulan.month === month ? bulan.items.find((i) => i.tgl === t) : null;
            const penuh = item && jumlahTerisi(item.data, options.periode) === options.wilayah.length;
            const ket = item ? `${item.forecaster}, ${penuh ? 'lengkap' : 'belum lengkap'}` : 'belum ada prakicu';
            return (
              <li key={t}>
                <button
                  type="button"
                  title={`${tanggalPendek(t)}: ${ket}`}
                  aria-label={`${tanggalPendek(t)}, ${ket}`}
                  aria-pressed={t === tgl}
                  onClick={() => (item ? buka(item) : gantiTanggal(t))}
                  className={`h-9 w-9 rounded-lg border text-[13px] font-semibold tabular-nums transition ${t === tgl ? 'ring-2 ring-[#1A499A] ring-offset-1' : ''} ${
                    item ? (penuh ? 'border-emerald-200 bg-emerald-100 text-emerald-800' : 'border-amber-200 bg-amber-100 text-amber-800') : 'border-[#E6E7E8] bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {Number(t.slice(8, 10))}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-slate-600">Hijau: lengkap. Kuning: ada wilayah yang kosong.</p>
      </FormCard>

      <FormCard
        title={`Prakicu ${tanggalPendek(tgl)}`}
        subtitle={`${lengkap} dari ${options.wilayah.length} wilayah lengkap${tersimpan ? ' · sudah tersimpan' : ''}${draf ? ' · belum disimpan' : ''}`}
        icon={CloudSun}
        actions={(
          <>
            {tersimpan && options.canManage && <Button variant="ghost" size="sm" icon={Trash2} onClick={hapus}>Hapus</Button>}
            <Button variant="ghost" size="sm" icon={Undo2} disabled={!draf} onClick={() => window.confirm('Buang isian yang belum disimpan?') && buangDraf()}>Batalkan</Button>
            <Button variant="success" size="sm" icon={Save} loading={menyimpan} disabled={!draf || !forecasterId || terkunci || membaca} onClick={simpan}>Simpan</Button>
          </>
        )}
      >
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div
            onDragOver={(e) => { e.preventDefault(); setSeret(true); }}
            onDragLeave={() => setSeret(false)}
            onDrop={(e) => { e.preventDefault(); setSeret(false); if (!membaca) bacaBerkas(e.dataTransfer.files); }}
            className={`flex flex-wrap items-center gap-4 rounded-xl border-2 border-dashed px-4 py-4 transition ${seret ? 'border-[#1A499A] bg-[#1A499A]/5' : 'border-slate-300'}`}
          >
            <input ref={fileRef} type="file" multiple accept=".json,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { bacaBerkas(e.target.files); e.target.value = ''; }} />
            <Button icon={Upload} loading={membaca} onClick={() => fileRef.current?.click()}>{membaca ? 'Membaca…' : 'Pilih JSON atau gambar'}</Button>
            <div className="min-w-[14rem] flex-1 text-[13px] text-slate-600">
              <p>Seret berkas ke sini, atau isi tabel langsung. Dua gambar untuk satu tanggal bisa dipilih sekaligus.</p>
              <p className="mt-0.5">Gambar dikirim ke Google Gemini untuk membaca tanggal, forecaster, dan lokasi. JSON dibaca di portal.</p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tanggal prakicu" htmlFor="prakicu-tgl" hint="Berlaku 08.00 WITA sampai 08.00 esoknya" required>
              <input id="prakicu-tgl" type="date" className={fieldClass()} value={tgl} onChange={(e) => gantiTanggal(e.target.value)} />
            </Field>
            <Field label="Forecaster" htmlFor="prakicu-fc" required>
              <select id="prakicu-fc" className={fieldClass({ invalid: Boolean(draf) && !forecasterId })} value={forecasterId} onChange={(e) => setDraf({ data, source, forecasterId: e.target.value ? Number(e.target.value) : '' })}>
                <option value="">Pilih forecaster</option>
                {forecasters.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </Field>
          </div>
        </div>

        {terkunci && (
          <p className="mt-4 flex gap-2 rounded-xl border border-[#4D99D3]/40 bg-[#4D99D3]/10 px-3 py-2 text-sm text-[#182168]"><Lock size={16} className="mt-0.5 shrink-0" aria-hidden="true" />Curah hujan tanggal ini sudah diisi, jadi prakicunya hanya bisa diubah admin atau Ketua Tim Forecaster.</p>
        )}
        {masalah.length > 0 && (
          <div className="mt-4 flex gap-2 rounded-xl border border-[#FAC016]/50 bg-[#FAC016]/10 px-3 py-2 text-sm text-[#7a5a00]" role="status">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <ul className="space-y-0.5">{masalah.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}

        <div className={`mt-4 grid gap-4 ${gambar.length ? '2xl:grid-cols-[minmax(0,1fr)_26rem]' : ''}`}>
          <fieldset disabled={terkunci || membaca} className="min-w-0 overflow-x-auto">
            <legend className="sr-only">Prakiraan cuaca per wilayah</legend>
            <table className="w-full border-collapse text-[13px] text-[#182168]">
              <thead className="bg-[#F5F7FA] font-display text-xs">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left">Kab/Kota (lokasi prakicu)</th>
                  {options.periode.map((p) => <th key={p.id} scope="col" className="px-2 py-2 text-left">{p.label}</th>)}
                  <th scope="col" className="px-3 py-2 text-left">Prakiraan</th>
                </tr>
              </thead>
              <tbody>
                {options.wilayah.map((w) => {
                  const hujan = prakiraanHujan(data[w.id]);
                  return (
                    <tr key={w.id} className="border-t border-[#E6E7E8]">
                      <th scope="row" className="px-3 py-1 text-left font-semibold whitespace-nowrap">{w.nama}{w.lokasi !== w.nama && <span className="font-normal text-slate-600"> ({w.lokasi})</span>}</th>
                      {options.periode.map((p) => {
                        const v = data[w.id]?.[p.id] || '';
                        return (
                          <td key={p.id} className="px-1 py-1">
                            <select
                              aria-label={`${w.nama}, ${p.label}`}
                              value={v}
                              onChange={(e) => ubah(w.id, p.id, e.target.value)}
                              className={fieldClass({ size: 'sm', className: `min-w-[9.25rem] !px-2 ${cuacaHujan(v) ? '!bg-blue-100 !text-[#1A499A]' : ''} ${!v && draf ? '!border-amber-400' : ''}` })}
                            >
                              <option value="">–</option>
                              {options.cuaca.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </td>
                        );
                      })}
                      <td className="px-3 py-1">{hujan === null ? <Badge tone="warning">Kosong</Badge> : hujan ? <Badge tone="info">Hujan</Badge> : <Badge>Tidak hujan</Badge>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-slate-600">Dihitung hujan bila salah satu periode hujan. Petir tanpa hujan tidak dihitung hujan.</p>
          </fieldset>
          {gambar.length > 0 && (
            <div className="order-first grid gap-3 sm:grid-cols-2 2xl:order-none 2xl:grid-cols-1 2xl:sticky 2xl:top-2 2xl:max-h-[calc(100vh-1rem)] 2xl:self-start 2xl:overflow-y-auto">
              {gambar.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer" title="Buka ukuran penuh"><img src={u} alt={`Gambar prakicu ${i + 1}`} className="w-full rounded-xl border border-[#E6E7E8]" /></a>)}
            </div>
          )}
        </div>
      </FormCard>
    </div>
  );
}
