import React, { useRef } from 'react';
import { AlertTriangle, Calculator, CheckCircle2, Copy, FileUp, RadioTower, RotateCcw } from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { copyText } from '@/utils/copyText';
import { daftarTanggal, namaBulan } from '@/utils/prakicuHelpers';
import { buatHeading, tampil, ubahKoreksi } from '@/utils/climatHelpers';
import { Badge, Button, FormCard } from '@/components/form';
import SelNilai from './SelNilai';

const TINGKAT = { hilang: ['danger', 'Data hilang'], guntur: ['warning', 'Guntur'], nilai: ['orange', 'Nilai'], info: ['info', 'Info'] };
const EKSTREM = [
  ['tMaks', 'Suhu harian tertinggi', '°C'], ['tMin', 'Suhu harian terendah', '°C'], ['tx', 'Suhu maksimum', '°C'], ['tn', 'Suhu minimum', '°C'],
  ['r', 'Hujan harian terbanyak', 'mm'], ['ff', 'Angin terkencang', 'kt'], ['ts', 'Hari guntur', 'hari'],
];

function Kelengkapan({ k, bulan }) {
  const bagian = [['Sehari sebelum', k.sebelum], [namaBulan(bulan), k.bulan], ['Sehari sesudah', k.sesudah]];
  return (
    <ul className="grid gap-2 sm:grid-cols-3">
      {bagian.map(([nama, b]) => {
        const lengkap = b.ada === b.perlu;
        const Ikon = lengkap ? CheckCircle2 : AlertTriangle;
        return (
          <li key={nama} className="flex items-center gap-2.5 rounded-xl border border-[#E6E7E8] bg-[#F5F7FA] px-3 py-2">
            <Ikon size={18} className={lengkap ? 'text-[#3f7a2c]' : 'text-[#a8410c]'} aria-hidden="true" />
            <span className="text-sm text-[#182168]"><b className="font-display font-semibold">{nama}</b><br /><span className="text-slate-600 tabular-nums">{b.ada} dari {b.perlu} jam</span></span>
          </li>
        );
      })}
    </ul>
  );
}

export default function SandiTab({ options, bulan, hasil, draf, setDraf, bisaIsi, belumDisimpan, menghitung, mengunggah, onUnggah }) {
  const { showToast } = useToast();
  const fileRef = useRef(null);
  const { bulanan, kelengkapan, temuan, sandi, ekstrem } = hasil;
  const adaData = kelengkapan.bulan.ada > 0;

  const salin = async (teks, pesan) => {
    if (await copyText(teks)) showToast(pesan, 'success');
    else showToast('Gagal menyalin. Blok teksnya lalu salin manual.', 'error');
  };
  const koreksiBulanan = (id, baca) => setDraf((d) => {
    const baru = { ...d.koreksiBulanan };
    if (baca.kosong) delete baru[id]; else baru[id] = baca.nilai;
    return { ...d, koreksiBulanan: baru };
  });
  const putuskanGuntur = (tgl, ya) => setDraf((d) => ({ ...d, koreksi: ubahKoreksi(d.koreksi, tgl, 'ts', ya) }));

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <FormCard
          title="Data BMKGSoft"
          subtitle="Form Sinop per jam, termasuk sehari sebelum dan sesudah"
          icon={FileUp}
          actions={bisaIsi && (
            <>
              <input ref={fileRef} type="file" multiple accept=".csv,.txt,.xlsx" className="hidden" onChange={(e) => { onUnggah([...e.target.files]); e.target.value = ''; }} />
              <Button size="sm" variant={adaData ? 'secondary' : 'primary'} icon={FileUp} loading={mengunggah} onClick={() => fileRef.current?.click()}>Unggah CSV/Excel</Button>
            </>
          )}
        >
          <Kelengkapan k={kelengkapan} bulan={bulan} />
          {adaData && kelengkapan.hilang.length > 0 && (
            <p className="mt-3 text-sm text-slate-600">Jam yang belum ada (UTC): {kelengkapan.hilang.slice(0, 8).map((j) => `${j.slice(8, 10)}/${j.slice(5, 7)} ${j.slice(11)}`).join(', ')}{kelengkapan.hilang.length > 8 && ` dan ${kelengkapan.hilang.length - 8} jam lain`}.</p>
          )}
          {!adaData && <p className="mt-3 text-sm text-slate-600">{bisaIsi ? 'Beberapa berkas bisa dipilih sekaligus. Data yang diunggah langsung tersimpan.' : 'Data bulan ini belum diunggah.'}</p>}
        </FormCard>

        {adaData && (
          <FormCard title="Nilai bulanan" subtitle="Seksi 1. Kosongkan isian untuk kembali ke hitungan, isi / bila tidak ada data" icon={Calculator} padding="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-[#182168]">
                <thead className="bg-[#F5F7FA] font-display text-xs text-slate-600">
                  <tr><th scope="col" className="px-5 py-2 text-left">Parameter</th><th scope="col" className="px-2 py-2 text-right">Hitungan</th><th scope="col" className="px-2 py-2 text-center">Dipakai</th><th scope="col" className="px-5 py-2 text-right">Hari hilang</th></tr>
                </thead>
                <tbody>
                  {options.bulanan.map((p) => {
                    const dikoreksi = p.id in draf.koreksiBulanan;
                    const des = p.desimal ? 2 : 0;
                    const hilang = bulanan.hilang[p.id];
                    return (
                      <tr key={p.id} className="border-t border-[#E6E7E8]">
                        <th scope="row" className="px-5 py-1.5 text-left font-semibold">{p.nama} <span className="font-normal text-slate-600">({p.satuan})</span></th>
                        <td className="px-2 text-right tabular-nums text-slate-600">{tampil(bulanan.hitungan[p.id], des)}</td>
                        <td className="px-2 text-center whitespace-nowrap">
                          <SelNilai label={`${p.nama} yang dipakai`} param={p} teks={tampil(bulanan.dipakai[p.id], dikoreksi ? undefined : des)} dikoreksi={dikoreksi} nonaktif={!bisaIsi} onUbah={(b) => koreksiBulanan(p.id, b)} className="w-24" />
                          <button type="button" aria-label={`Kembalikan ${p.nama} ke hitungan`} title="Kembalikan ke hitungan" onClick={() => koreksiBulanan(p.id, { kosong: true })} className={`ml-1 rounded-lg p-1.5 align-middle text-[#1A499A] hover:bg-[#1A499A]/10 ${dikoreksi && bisaIsi ? '' : 'invisible'}`}><RotateCcw size={14} /></button>
                        </td>
                        <td className={`px-5 text-right tabular-nums ${hilang ? 'font-semibold text-[#DD101A]' : 'text-slate-600'}`}>{hilang ?? ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </FormCard>
        )}
      </div>

      {adaData && (
        <div className="min-w-0 space-y-4 xl:sticky xl:top-2">
          <FormCard
            title="Hasil sandi"
            subtitle={menghitung ? 'Menghitung ulang…' : belumDisimpan ? 'Ada perubahan yang belum disimpan' : 'Sesuai data tersimpan'}
            icon={RadioTower}
            tone="success"
            actions={(
              <>
                <Button size="sm" icon={Copy} disabled={!sandi || menghitung} onClick={() => salin(sandi, 'Sandi CLIMAT disalin.')}>Salin Sandi</Button>
                <Button size="sm" variant="secondary" icon={Copy} disabled={!sandi || menghitung} onClick={() => salin(`${buatHeading(options.stasiun)}\n${sandi}`, 'Sandi dan heading disalin.')}>Salin + Heading</Button>
              </>
            )}
          >
            <pre aria-live="polite" className="whitespace-pre-wrap break-words rounded-xl border border-[#E6E7E8] bg-[#F5F7FA] p-4 font-mono text-sm font-semibold leading-relaxed text-[#182168]">{sandi || 'Belum ada nilai yang bisa disandi.'}</pre>
            <label className="mt-3 flex items-start gap-2.5 text-sm text-[#182168]">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#1A499A]" disabled={!bisaIsi} checked={draf.opsi.tulisSemua === true} onChange={(e) => setDraf((d) => ({ ...d, opsi: { ...d.opsi, tulisSemua: e.target.checked } }))} />
              <span>Tulis semua kelompok seksi 3 dan <code className="font-mono">711200</code>, seperti BMKGSatu. <span className="text-slate-600">Menurut peraturan, kelompok yang bernilai nol tidak perlu ditulis.</span></span>
            </label>
          </FormCard>

          <FormCard title="Perlu dicek" icon={AlertTriangle} tone={temuan.some((t) => t.tingkat !== 'info') ? 'warning' : 'info'} padding="px-5 py-2">
            {temuan.length === 0 ? <p className="py-2 text-sm text-slate-600">Tidak ada yang perlu dicek.</p> : (
              <ul className="max-h-96 divide-y divide-[#E6E7E8] overflow-y-auto">
                {temuan.map((t) => (
                  <li key={`${t.teks}${t.tgl[0]}`} className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 py-2.5 text-sm text-[#182168]">
                    <Badge tone={TINGKAT[t.tingkat][0]}>{TINGKAT[t.tingkat][1]}</Badge>
                    <span className="min-w-0 flex-1 basis-56">{t.tgl.length > 0 && <b>Tgl {daftarTanggal(t.tgl)}: </b>}{t.teks}</span>
                    {t.tingkat === 'guntur' && bisaIsi && (
                      <span className="flex gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => putuskanGuntur(t.tgl[0], true)}>Hitung</Button>
                        <Button size="sm" variant="ghost" onClick={() => putuskanGuntur(t.tgl[0], false)}>Abaikan</Button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </FormCard>

          <FormCard title="Ekstrem bulan ini" subtitle="Seksi 4" icon="fas fa-temperature-high" padding="px-5 py-2">
            <dl className="divide-y divide-[#E6E7E8] text-sm">
              {EKSTREM.map(([id, nama, satuan]) => (
                <div key={id} className="flex justify-between gap-3 py-1.5">
                  <dt className="text-slate-600">{nama}</dt>
                  <dd className="text-right font-semibold text-[#182168]">{ekstrem[id] ? <>{tampil(ekstrem[id].v)} {satuan}{ekstrem[id].tgl.length > 0 && <span className="font-normal text-slate-600"> · tgl {ekstrem[id].tgl.join(', ')}</span>}</> : 'Tidak ditulis, ada hari hilang'}</dd>
                </div>
              ))}
            </dl>
          </FormCard>
        </div>
      )}
    </div>
  );
}
