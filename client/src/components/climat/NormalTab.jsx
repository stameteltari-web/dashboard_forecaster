import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Database, Save, SlidersHorizontal, Undo2 } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { useFormSession } from '@/hooks/useFormSession';
import { BULAN } from '@/utils/prakicuHelpers';
import { bacaSel, tampil } from '@/utils/climatHelpers';
import { Button, Field, FormCard, SessionBanner, fieldClass } from '@/components/form';

const TAHUN_AWAL = 1991;

/** Nilai seksi 1 per tahun untuk bulan kalender yang sama, bahan seksi 2, persen matahari, dan Rd. */
export default function NormalTab({ options, bulan, hasil, draf, setDraf, bisaIsi, onTersimpan }) {
  const { showToast } = useToast();
  const bulanKe = Number(bulan.slice(5, 7));
  const [data, setData] = useState({ bulanKe: null, baris: {} });
  const [sel, setSel] = useState({}); // { "tahun|param": teks } untuk bulanKe
  const [menyimpan, setMenyimpan] = useState(false);
  const tahunIni = Number(options.bulanIni.slice(0, 4));
  const params = options.bulanan;

  const muat = useCallback(async () => {
    try {
      const res = await api.getClimatNilai(bulanKe);
      setData({ bulanKe, baris: Object.fromEntries(res.items.map((x) => [x.tahun, x])) });
    } catch (err) {
      showToast(err.message || 'Gagal memuat data normal.', 'error');
    }
  }, [bulanKe, showToast]);
  useEffect(() => { muat(); }, [muat]);

  const jumlah = Object.keys(sel).length;
  const session = useFormSession({
    formId: `climat-normal-${bulanKe}`,
    enabled: bisaIsi && jumlah > 0,
    snapshot: { sel },
    onRestore: (d) => bisaIsi && setSel(d.sel || {}),
  });
  const batalkan = () => { setSel({}); session.clearSession(); };

  const tahun = useMemo(() => {
    const awal = Math.min(TAHUN_AWAL, ...Object.keys(data.baris).map(Number));
    return Array.from({ length: tahunIni - awal + 1 }, (_, i) => awal + i);
  }, [data, tahunIni]);
  const asli = (t, p) => { const v = data.baris[t]?.[p.id]; return v === null || v === undefined ? '' : tampil(v); };
  const salah = Object.entries(sel).filter(([k, v]) => bacaSel(v, params.find((p) => p.id === k.split('|')[1])).salah);

  const terapkan = (items) => setSel((lama) => {
    const baru = { ...lama };
    for (const [t, p, teks] of items) {
      if (teks.trim().replace('.', ',') === asli(t, p)) delete baru[`${t}|${p.id}`]; else baru[`${t}|${p.id}`] = teks;
    }
    return baru;
  });
  const tempel = (e) => {
    const pos = e.target.dataset?.norm;
    const teks = e.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n$/, '');
    if (!pos || !/[\t\n]/.test(teks)) return;
    e.preventDefault();
    const [y0, x0] = pos.split('-').map(Number);
    let dilewati = 0;
    const items = [];
    teks.split('\n').forEach((baris, dy) => baris.split('\t').forEach((isi, dx) => {
      const t = tahun[y0 + dy];
      const p = params[x0 + dx];
      if (!t || !p || data.baris[t]?.sumber === 'laporan') { if (isi.trim()) dilewati += 1; return; }
      items.push([t, p, isi.trim()]);
    }));
    terapkan(items);
    showToast(`${items.length} sel ditempel.${dilewati ? ` ${dilewati} nilai di luar tabel atau milik laporan dilewati.` : ''}`, dilewati ? 'error' : 'success');
  };
  const pindah = (e) => {
    const pos = e.target.dataset?.norm;
    const arah = { Enter: 1, ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!pos || !arah) return;
    e.preventDefault();
    const [y, x] = pos.split('-').map(Number);
    document.querySelector(`[data-norm="${y + arah}-${x}"]`)?.focus();
  };

  const simpan = async () => {
    setMenyimpan(true);
    try {
      const items = [...new Set(Object.keys(sel).map((k) => Number(k.split('|')[0])))].map((t) => ({
        tahun: t, bulan: bulanKe,
        ...Object.fromEntries(params.map((p) => [p.id, bacaSel(sel[`${t}|${p.id}`] ?? asli(t, p), p).nilai ?? null])),
      }));
      await api.saveClimatNilai(items);
      batalkan();
      await muat();
      onTersimpan();
      showToast(`Data normal ${BULAN[bulanKe - 1]} disimpan.`, 'success');
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan data normal.', 'error');
    } finally {
      setMenyimpan(false);
    }
  };

  const { normalAwal, normalAkhir } = draf.opsi;
  const lama = normalAwal ? normalAkhir - normalAwal + 1 : 0;
  const setPeriode = (n, akhir) => setDraf((d) => {
    const opsi = { ...d.opsi };
    delete opsi.normalAwal;
    delete opsi.normalAkhir;
    return { ...d, opsi: n ? { ...opsi, normalAwal: akhir - n + 1, normalAkhir: akhir } : opsi };
  });
  const { normal, rd } = hasil;

  return (
    <div className="space-y-4">
      <SessionBanner restoredAt={session.restoredAt} label={`${jumlah} perubahan data normal`} onReset={batalkan} />
      <FormCard title="Periode normal" subtitle="Ikut tersimpan bersama laporan bulan ini" icon={SlidersHorizontal}>
        <div className="grid gap-4 md:grid-cols-[12rem_10rem_1fr]">
          <Field label="Lama periode" htmlFor="climat-lama">
            <select id="climat-lama" className={fieldClass({ size: 'sm' })} disabled={!bisaIsi} value={lama} onChange={(e) => setPeriode(Number(e.target.value), normalAkhir || 2020)}>
              <option value={0}>Belum dipakai</option>
              {[10, 20, 30].map((n) => <option key={n} value={n}>{n} tahun</option>)}
            </select>
          </Field>
          <Field label="Tahun akhir" htmlFor="climat-akhir">
            <select id="climat-akhir" className={fieldClass({ size: 'sm' })} disabled={!bisaIsi || !lama} value={normalAkhir || 2020} onChange={(e) => setPeriode(lama, Number(e.target.value))}>
              {Array.from({ length: tahunIni - 2000 + 1 }, (_, i) => tahunIni - i).map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
          <div className="self-end text-sm text-slate-600">
            {!lama ? 'Seksi 2, persen matahari, dan Rd belum diisi.' : (
              <>
                <p>Periode {normalAwal}–{normalAkhir}: {normal?.cukup ? 'cukup untuk seksi 2.' : 'belum ada parameter dengan 10 tahun data, jadi seksi 2 tidak ditulis.'}</p>
                <p>Rd memakai hujan {normalAkhir - rd.perlu + 1}–{normalAkhir}: {rd.tahun} dari {rd.perlu} tahun terisi{rd.tahun < rd.perlu ? ', jadi ditulis /' : ''}.</p>
              </>
            )}
          </div>
        </div>
      </FormCard>

      <FormCard
        title={`Nilai ${BULAN[bulanKe - 1]} per tahun`}
        subtitle="Terisi sendiri dari laporan tersimpan. Tahun lain diketik, ditempel dari Excel, atau dibuat dengan mengunggah datanya di bulan itu"
        icon={Database}
        padding="p-0"
        actions={bisaIsi && (
          <>
            {jumlah > 0 && <Button size="sm" variant="ghost" icon={Undo2} onClick={() => window.confirm(`Batalkan ${jumlah} perubahan yang belum disimpan?`) && batalkan()}>Batalkan</Button>}
            <Button size="sm" variant="success" icon={Save} loading={menyimpan} disabled={!jumlah || salah.length > 0} onClick={simpan}>{jumlah ? `Simpan ${jumlah} nilai` : 'Simpan Nilai'}</Button>
          </>
        )}
      >
        {salah.length > 0 && <p role="status" className="border-b border-[#E6E7E8] px-5 py-2 text-sm font-semibold text-[#DD101A]">{salah.length} nilai belum benar, mis. tahun {salah[0][0].split('|')[0]}: &quot;{salah[0][1]}&quot;.</p>}
        <div className="max-h-[60vh] overflow-auto" onPaste={tempel} onKeyDown={pindah} aria-busy={data.bulanKe !== bulanKe}>
          <table className="w-full border-collapse text-[#182168]">
            <thead className="sticky top-0 z-20 bg-[#F5F7FA] font-display text-xs">
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-[#F5F7FA] px-3 py-2">Tahun</th>
                {params.map((p) => <th key={p.id} scope="col" title={p.nama} className="px-1 py-2 whitespace-nowrap">{p.label} <span className="font-medium text-slate-600">({p.satuan})</span></th>)}
                <th scope="col" className="px-3 py-2 text-left">Sumber</th>
              </tr>
            </thead>
            <tbody>
              {tahun.map((t, y) => {
                const dariLaporan = data.baris[t]?.sumber === 'laporan';
                return (
                  <tr key={t} className="border-t border-[#E6E7E8]">
                    <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-0.5 text-right font-semibold tabular-nums">{t}</th>
                    {params.map((p, x) => {
                      const k = `${t}|${p.id}`;
                      const ubah = k in sel;
                      const keliru = ubah && bacaSel(sel[k], p).salah;
                      return (
                        <td key={p.id} className="p-0.5">
                          <input
                            data-norm={`${y}-${x}`}
                            aria-label={`${p.nama} ${BULAN[bulanKe - 1]} ${t}`}
                            aria-invalid={keliru || undefined}
                            inputMode="decimal"
                            autoComplete="off"
                            disabled={!bisaIsi || dariLaporan || data.bulanKe !== bulanKe}
                            value={sel[k] ?? asli(t, p)}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => terapkan([[t, p, e.target.value]])}
                            className={`w-full min-w-[4rem] rounded-lg border px-1.5 py-1 text-center text-[13px] font-semibold tabular-nums text-[#182168] outline-none focus:border-[#1A499A] focus:ring-2 focus:ring-[#1A499A]/20 disabled:bg-[#F5F7FA] ${keliru ? 'border-[#DD101A] !bg-red-50' : ubah ? 'border-amber-400 !bg-amber-50' : 'border-[#E6E7E8] bg-white'}`}
                          />
                        </td>
                      );
                    })}
                    <td className="px-3 text-xs text-slate-600 whitespace-nowrap">{dariLaporan ? 'Laporan' : data.baris[t] ? 'Manual' : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </FormCard>
    </div>
  );
}
