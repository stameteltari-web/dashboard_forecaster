import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CloudRain, Download, FileUp, Save, Undo2 } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { useFormSession } from '@/hooks/useFormSession';
import { hariDalamBulan, namaBulan, normalCh, tampilCh, tanggalPendek, unduh } from '@/utils/prakicuHelpers';
import { Button, Field, FormCard, SegmentedTabs, SessionBanner, fieldClass } from '@/components/form';
import BulanPicker from './BulanPicker';

const KOSONG = {};

const BarisCh = memo(function BarisCh({ tgl, y, wilayah, simpanan, draf, nonaktif, onUbah }) {
  const terisi = wilayah.filter((w) => (draf[w.id] ?? simpanan[w.id] ?? '') !== '').length;
  return (
    <tr className="border-t border-[#E6E7E8]">
      <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-0.5 text-right font-semibold tabular-nums">{Number(tgl.slice(8, 10))}</th>
      {wilayah.map((w, x) => {
        const berubah = draf[w.id] !== undefined;
        const nilai = berubah ? draf[w.id] : tampilCh(simpanan[w.id]);
        const salah = berubah && normalCh(nilai).salah;
        return (
          <td key={w.id} className="p-0.5">
            <input
              data-sel={`${y}-${x}`}
              aria-label={`Curah hujan ${w.nama}, ${tanggalPendek(tgl)}`}
              aria-invalid={salah || undefined}
              inputMode="decimal"
              autoComplete="off"
              disabled={nonaktif}
              value={nilai}
              onChange={(e) => onUbah(tgl, w.id, e.target.value)}
              className={`w-full min-w-[3.75rem] rounded-md border px-1.5 py-1 text-center text-[13px] font-semibold tabular-nums text-[#182168] outline-none focus:border-[#1A499A] focus:ring-2 focus:ring-[#1A499A]/20 ${
                salah ? 'border-[#DD101A] !bg-red-50' : berubah ? 'border-amber-400 !bg-amber-50' : 'border-[#E6E7E8] bg-white'
              }`}
            />
          </td>
        );
      })}
      <td className="px-2 text-center text-xs text-slate-600 tabular-nums">{terisi}/{wilayah.length}</td>
    </tr>
  );
});

export default function CurahHujanTab({ month, setMonth, options }) {
  const { showToast } = useToast();
  const [simpanan, setSimpanan] = useState({ month: null, nilai: {} });
  const [draf, setDraf] = useState({}); // { tgl: { wilayahId: teks } }, hanya sel yang berubah
  const [menyimpan, setMenyimpan] = useState(false);
  const [impor, setImpor] = useState(null); // { file, penakaran, mapping, hasil }
  const [membaca, setMembaca] = useState(false);
  const fileRef = useRef(null);
  const { wilayah, canManage } = options;
  const hari = useMemo(() => hariDalamBulan(month), [month]);
  const loading = simpanan.month !== month;

  const perubahan = useMemo(() => Object.entries(draf).flatMap(([tgl, row]) => Object.entries(row).map(([id, isi]) => ({ tgl, wilayah: id, isi }))), [draf]);
  const salah = perubahan.filter((p) => normalCh(p.isi).salah);
  const bulanLain = [...new Set(perubahan.map((p) => p.tgl.slice(0, 7)))].filter((m) => m !== month).sort();

  const session = useFormSession({
    formId: 'prakicu-ch',
    enabled: canManage && perubahan.length > 0,
    snapshot: { draf },
    onRestore: (d) => canManage && setDraf(d.draf || {}),
  });

  const muat = useCallback(async (m) => {
    try {
      const res = await api.getCurahHujan(m);
      setSimpanan({ month: m, nilai: res.nilai });
    } catch (err) {
      setSimpanan({ month: m, nilai: {} });
      showToast(err.message || 'Gagal memuat curah hujan.', 'error');
    }
  }, [showToast]);
  useEffect(() => { muat(month); }, [month, muat]);

  /** Sel yang kembali sama dengan data tersimpan tidak dianggap perubahan. */
  const terapkan = useCallback((items) => {
    setDraf((lama) => {
      const baru = { ...lama };
      const disalin = new Set();
      for (const { tgl, id, isi } of items) {
        if (!disalin.has(tgl)) { baru[tgl] = { ...baru[tgl] }; disalin.add(tgl); }
        const asli = tgl.slice(0, 7) === simpanan.month ? (simpanan.nilai[tgl]?.[id] ?? '') : null;
        if (asli !== null && normalCh(isi).isi === asli) delete baru[tgl][id];
        else baru[tgl][id] = isi;
        if (!Object.keys(baru[tgl]).length) { delete baru[tgl]; disalin.delete(tgl); }
      }
      return baru;
    });
  }, [simpanan]);
  const ubah = useCallback((tgl, id, isi) => terapkan([{ tgl, id, isi }]), [terapkan]);

  const batalkan = () => {
    setDraf({});
    session.clearSession();
  };

  const fokus = (y, x) => {
    const el = document.querySelector(`[data-sel="${y}-${x}"]`);
    if (el) { el.focus(); el.select(); }
  };
  const keyDown = (e) => {
    const sel = e.target.dataset?.sel;
    if (!sel) return;
    const [y, x] = sel.split('-').map(Number);
    if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); fokus(y + (e.shiftKey ? -1 : 1), x); }
    if (e.key === 'ArrowUp') { e.preventDefault(); fokus(y - 1, x); }
  };
  /** Tempel blok sel dari Excel mulai dari sel yang dipilih. */
  const paste = (e) => {
    const sel = e.target.dataset?.sel;
    const teks = e.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n$/, '');
    if (!sel || !/[\t\n]/.test(teks)) return;
    e.preventDefault();
    const [y0, x0] = sel.split('-').map(Number);
    const items = [];
    let luar = 0;
    teks.split('\n').forEach((baris, dy) => baris.split('\t').forEach((isi, dx) => {
      const tgl = hari[y0 + dy];
      const w = wilayah[x0 + dx];
      if (!tgl || !w || tgl > options.today) { if (isi.trim()) luar += 1; return; }
      items.push({ tgl, id: w.id, isi: isi.trim() });
    }));
    terapkan(items);
    showToast(`${items.length} sel ditempel.${luar ? ` ${luar} nilai di luar tabel dilewati.` : ''}`, luar ? 'error' : 'success');
  };

  const simpan = async () => {
    setMenyimpan(true);
    try {
      const res = await api.saveCurahHujan(perubahan);
      batalkan();
      await muat(month);
      showToast(`${res.disimpan} nilai disimpan${res.dihapus ? `, ${res.dihapus} dikosongkan` : ''}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan curah hujan.', 'error');
    } finally {
      setMenyimpan(false);
    }
  };

  const baca = async (opsi) => {
    setMembaca(true);
    try {
      const hasil = await api.bacaCurahHujan({ ...opsi, month: opsi.month });
      setImpor({ ...opsi, hasil });
    } catch (err) {
      showToast(err.message || 'Berkas tidak bisa dibaca.', 'error');
    } finally {
      setMembaca(false);
    }
  };
  const pilihBerkas = (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { showToast('Ukuran berkas maksimal 5 MB.', 'error'); return; }
    baca({ file, month, penakaran: false, mapping: {} });
  };
  const masukkan = () => {
    const { hasil } = impor;
    terapkan(hasil.nilai.map((v) => ({ tgl: v.tgl, id: v.wilayah, isi: tampilCh(v.isi) })));
    if (!hasil.nilai.some((v) => v.tgl.startsWith(month))) setMonth(hasil.akhir.slice(0, 7));
    setImpor(null);
    showToast(`${hasil.nilai.length} nilai dimasukkan ke tabel. Periksa, lalu tekan Simpan.`, 'success');
  };

  const unduhTemplate = async () => {
    try {
      unduh(await api.downloadTemplateCh(month));
    } catch (err) {
      showToast(err.message || 'Gagal membuat template.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {canManage && <SessionBanner restoredAt={session.restoredAt} label={`${perubahan.length} perubahan curah hujan`} onReset={batalkan} />}

      {impor && (
        <FormCard title="Pratinjau impor" subtitle={`${impor.file.name}${impor.hasil.lembar ? ` · lembar ${impor.hasil.lembar}` : ''}`} icon={FileUp} tone="info">
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-4 text-sm text-[#182168]">
              <div>
                <p className="font-display text-base font-semibold">{impor.hasil.nilai.length} nilai siap dimasukkan</p>
                {impor.hasil.nilai.length > 0 && <p className="text-slate-600">{impor.hasil.wilayah} wilayah, {impor.hasil.hari} hari ({tanggalPendek(impor.hasil.awal)} sampai {tanggalPendek(impor.hasil.akhir)})</p>}
                {impor.hasil.menimpa > 0 && <p className="mt-1 font-semibold text-[#a8410c]">{impor.hasil.menimpa} nilai berbeda dari data tersimpan dan akan menggantinya.</p>}
              </div>
              <Field label="Tanggal di berkas berarti" hint={impor.penakaran ? 'Curah hujan 27 Des dicatat sebagai kejadian 26 Des.' : 'Curah hujan 26 Des dicocokkan dengan prakicu 26 Des.'}>
                <SegmentedTabs size="sm" items={[{ id: 'kejadian', label: 'Hari kejadian hujan' }, { id: 'takar', label: 'Hari penakaran (pagi esoknya)' }]} value={impor.penakaran ? 'takar' : 'kejadian'} onChange={(v) => !membaca && baca({ ...impor, penakaran: v === 'takar' })} />
              </Field>
              {[...impor.hasil.kolomAsing.map((k) => k.nama), ...Object.keys(impor.mapping)].map((nama) => (
                <Field key={nama} label={`Kolom "${nama}" termasuk wilayah mana?`} htmlFor={`map-${nama}`}>
                  <select id={`map-${nama}`} disabled={membaca} className={fieldClass({ size: 'sm', invalid: impor.mapping[nama] === undefined })} value={impor.mapping[nama] ?? '?'} onChange={(e) => baca({ ...impor, mapping: { ...impor.mapping, [nama]: e.target.value } })}>
                    {impor.mapping[nama] === undefined && <option value="?" disabled>Pilih wilayah</option>}
                    <option value="">Abaikan kolom ini</option>
                    {wilayah.map((w) => <option key={w.id} value={w.id}>{w.nama}</option>)}
                  </select>
                </Field>
              ))}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" loading={membaca} disabled={!impor.hasil.nilai.length} onClick={masukkan}>Masukkan ke tabel</Button>
                <Button size="sm" variant="ghost" onClick={() => setImpor(null)}>Batal</Button>
              </div>
            </div>
            <div className="text-sm">
              {impor.hasil.masalah.length === 0 ? <p className="text-slate-600">Tidak ada baris yang bermasalah.</p> : (
                <>
                  <p className="mb-1 flex items-center gap-2 font-semibold text-[#7a5a00]"><AlertTriangle size={16} aria-hidden="true" />{impor.hasil.masalah.length} hal dilewati</p>
                  <ul className="max-h-56 list-disc space-y-0.5 overflow-y-auto pl-6 text-[#182168]">{impor.hasil.masalah.map((t, i) => <li key={`${i}-${t}`}>{t}</li>)}</ul>
                </>
              )}
            </div>
          </div>
        </FormCard>
      )}

      <FormCard
        title={`Curah hujan ${namaBulan(month)} (mm)`}
        subtitle={canManage ? 'Isi per sel, tempel blok sel dari Excel, atau impor berkas' : 'Diisi admin atau Ketua Tim Forecaster'}
        icon={CloudRain}
        padding="p-0"
        actions={(
          <>
            <BulanPicker value={month} onChange={setMonth} max={options.today.slice(0, 7)} />
            {canManage && (
              <>
                <input ref={fileRef} type="file" accept=".csv,.txt,.xlsx" className="hidden" onChange={(e) => { pilihBerkas(e.target.files?.[0]); e.target.value = ''; }} />
                <Button size="sm" variant="secondary" icon={Download} onClick={unduhTemplate}>Unduh Template</Button>
                <Button size="sm" variant="secondary" icon={FileUp} loading={membaca} onClick={() => fileRef.current?.click()}>Impor CSV/Excel</Button>
                {perubahan.length > 0 && <Button size="sm" variant="ghost" icon={Undo2} onClick={() => window.confirm(`Batalkan ${perubahan.length} perubahan yang belum disimpan?`) && batalkan()}>Batalkan</Button>}
                <Button size="sm" variant="success" icon={Save} loading={menyimpan} disabled={!perubahan.length || salah.length > 0 || loading} onClick={simpan}>{perubahan.length ? `Simpan ${perubahan.length} perubahan` : 'Simpan'}</Button>
              </>
            )}
          </>
        )}
      >
        {(salah.length > 0 || bulanLain.length > 0) && (
          <div className="space-y-0.5 border-b border-[#E6E7E8] px-5 py-2 text-sm" role="status">
            {salah.length > 0 && <p className="font-semibold text-[#DD101A]">{salah.length} nilai belum benar, mis. {tanggalPendek(salah[0].tgl)} {wilayah.find((w) => w.id === salah[0].wilayah)?.nama}: "{salah[0].isi}". Isi angka 0–1000 atau kode di bawah tabel.</p>}
            {bulanLain.length > 0 && <p className="text-[#7a5a00]">Ada juga perubahan di {bulanLain.map(namaBulan).join(', ')}, ikut disimpan.</p>}
          </div>
        )}
        <div className="max-h-[72vh] overflow-auto" onKeyDown={keyDown} onPaste={paste} aria-busy={loading}>
          <table className="w-full border-collapse text-[#182168]">
            <thead className="sticky top-0 z-20 bg-[#F5F7FA] font-display text-xs">
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-[#F5F7FA] px-3 py-2">Tgl</th>
                {wilayah.map((w) => <th key={w.id} scope="col" title={w.nama} className="px-1 py-2 whitespace-nowrap">{w.singkat}</th>)}
                <th scope="col" className="px-2 py-2">Terisi</th>
              </tr>
            </thead>
            <tbody>
              {hari.map((tgl, y) => (
                <BarisCh key={tgl} tgl={tgl} y={y} wilayah={wilayah} simpanan={(!loading && simpanan.nilai[tgl]) || KOSONG} draf={draf[tgl] || KOSONG} nonaktif={!canManage || loading || tgl > options.today} onUbah={ubah} />
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-[#E6E7E8] px-5 py-3 text-xs text-slate-600">
          Lebih dari 0 = hujan. <b>0</b> atau <b>-</b> = tidak hujan. <b>8888</b> atau <b>TTU</b> = tidak terukur, dihitung hujan. <b>9999</b> atau kosong = tidak ada data, tidak diverifikasi. Tanggal = hari kejadian (08.00 WITA sampai 08.00 esoknya).
        </p>
      </FormCard>
    </div>
  );
}
