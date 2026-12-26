import React, { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, CalendarDays, ChevronDown, Download, MapPin, Users } from 'lucide-react';
import api from '@/api/client';
import { useToast } from '@/context/ToastContext';
import { FormCard, Button } from '@/components/form';
import { cuacaHujan, daftarTanggal, namaBulan, persen, tampilCh, tanggalPendek, unduh } from '@/utils/prakicuHelpers';
import BulanPicker from './BulanPicker';

const METRIK = [
  { key: 'pc', label: 'Akurasi (PC)', na: 'N/A' },
  { key: 'bias', label: 'Bias', na: 'N/A (*)' },
  { key: 'ts', label: 'Threat Score', na: 'N/A (**)' },
];
const SEL = [
  { key: 'a', label: 'Hit', arti: 'prakiraan hujan, terjadi hujan' },
  { key: 'b', label: 'False alarm', arti: 'prakiraan hujan, tidak terjadi hujan' },
  { key: 'c', label: 'Miss', arti: 'prakiraan tidak hujan, terjadi hujan' },
  { key: 'd', label: 'Correct negative', arti: 'prakiraan tidak hujan, tidak terjadi hujan' },
];
const HASIL_TONE = {
  a: 'text-[#3f7a2c]', d: 'text-[#3f7a2c]', b: 'text-[#a8410c]', c: 'text-[#DD101A]',
};
const TH = 'px-2 py-2 font-display text-xs font-semibold whitespace-nowrap';
const TD = 'px-2 py-1.5 text-center tabular-nums whitespace-nowrap';

function Catatan({ rows }) {
  const bias = rows.some((r) => r.bias === null);
  const ts = rows.some((r) => r.ts === null);
  if (!bias && !ts) return null;
  return (
    <div className="mt-2 text-xs italic text-slate-600">
      {bias && <p>* Bias N/A: tidak ada kejadian hujan observasi (a + c = 0).</p>}
      {ts && <p>** Threat Score N/A: tidak ada kejadian hujan observasi maupun prakiraan hujan (a + b + c = 0).</p>}
    </div>
  );
}

/** Tiga panel batang dengan skala masing-masing; Bias bisa lebih dari 100%, jadi diberi garis acuan 100%. */
function Grafik({ rows, judul }) {
  const skala = (key) => (key === 'bias' ? Math.max(1, ...rows.map((r) => r.bias ?? 0)) : 1);
  return (
    <figure className="min-w-0">
      <figcaption className="font-display text-sm font-semibold text-[#182168] mb-2">{judul}</figcaption>
      <div className="overflow-x-auto">
        <div className="grid min-w-[520px] grid-cols-[minmax(7rem,10rem)_repeat(3,minmax(0,1fr))] gap-x-3 text-xs text-[#182168]">
          <span />
          {METRIK.map((m) => <span key={m.key} className="pb-1 font-display font-semibold text-slate-600">{m.label}</span>)}
          {rows.map((r) => (
            <React.Fragment key={r.nama}>
              <span className="truncate py-1" title={r.nama}>{r.nama}</span>
              {METRIK.map((m) => {
                const max = skala(m.key);
                const lebar = ((r[m.key] ?? 0) / max) * 100;
                return (
                  <span key={m.key} className="flex items-center pr-[4.5rem]" title={`${r.nama} · ${m.label}: ${persen(r[m.key], m.na)}`}>
                    <span className="relative block h-full w-full border-l border-slate-300">
                      {m.key === 'bias' && <span className="absolute inset-y-0 border-l border-dashed border-slate-400" style={{ left: `${100 / max}%` }} aria-hidden="true" />}
                      <span className="absolute left-0 top-1/2 h-2.5 -translate-y-1/2 rounded-r bg-blue-500" style={{ width: `${lebar}%` }} aria-hidden="true" />
                      <span className="absolute top-1/2 -translate-y-1/2 pl-1.5 whitespace-nowrap tabular-nums" style={{ left: `${lebar}%` }}><span className="bg-white">{persen(r[m.key], m.na)}</span></span>
                    </span>
                  </span>
                );
              })}
            </React.Fragment>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-600">Garis putus-putus pada Bias = 100%: jumlah prakiraan hujan sama dengan jumlah kejadian hujan.</p>
    </figure>
  );
}

function TabelRekap({ rows, kolomNama, kolomJumlah, jumlah, peringkat = true }) {
  return (
    <div className="min-w-0">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px] text-[#182168]">
          <thead className="bg-[#F5F7FA]">
            <tr>
              {peringkat && <th scope="col" className={TH}>#</th>}
              <th scope="col" className={`${TH} text-left`}>{kolomNama}</th>
              <th scope="col" className={TH}>{kolomJumlah}</th>
              {SEL.map((s) => <th key={s.key} scope="col" className={TH} title={`${s.label}: ${s.arti}`}>{s.key}</th>)}
              {METRIK.map((m) => <th key={m.key} scope="col" className={TH}>{m.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.nama} className="border-t border-[#E6E7E8]">
                {peringkat && <td className={TD}>{i + 1}</td>}
                <th scope="row" className="px-2 py-1.5 text-left font-semibold">{r.nama}</th>
                <td className={TD}>{r[jumlah]}</td>
                {SEL.map((s) => <td key={s.key} className={TD}>{r[s.key]}</td>)}
                {METRIK.map((m) => <td key={m.key} className={`${TD} ${m.key === 'pc' ? 'font-bold' : ''}`}>{persen(r[m.key], m.na)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Catatan rows={rows} />
    </div>
  );
}

function RincianTanggal({ data, tgl, hasil, options }) {
  return (
    <div className="overflow-x-auto bg-[#F5F7FA] px-3 py-2">
      <table className="w-full border-collapse text-[13px] text-[#182168]">
        <thead>
          <tr>
            <th scope="col" className={`${TH} text-left`}>Kab/Kota</th>
            {options.periode.map((p) => <th key={p.id} scope="col" className={TH}>{p.label}</th>)}
            <th scope="col" className={TH}>CH (mm)</th>
            <th scope="col" className={TH}>Hasil</th>
          </tr>
        </thead>
        <tbody>
          {options.wilayah.map((w) => {
            const row = data.prakiraan[tgl]?.[w.id];
            const sel = SEL.find((s) => s.key === hasil[w.id]);
            return (
              <tr key={w.id} className="border-t border-[#E6E7E8]">
                <th scope="row" className="px-2 py-1 text-left font-semibold whitespace-nowrap">{w.nama}</th>
                {options.periode.map((p) => <td key={p.id} className={`${TD} ${cuacaHujan(row?.[p.id]) ? 'font-bold text-[#1A499A]' : ''}`}>{row?.[p.id] || '–'}</td>)}
                <td className={TD}>{tampilCh(data.ch[tgl]?.[w.id]) || 'kosong'}</td>
                <td className={`${TD} font-semibold ${sel ? HASIL_TONE[sel.key] : 'text-slate-500'}`}>{sel ? `${sel.label} (${sel.key})` : 'Dilewati'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function VerifikasiTab({ month, setMonth, options }) {
  const { showToast } = useToast();
  const [state, setState] = useState({ month: null, data: null, error: '' });
  const [buka, setBuka] = useState(null);
  const [mengunduh, setMengunduh] = useState(false);

  useEffect(() => {
    let batal = false;
    api.getPrakicuVerifikasi(month)
      .then((data) => { if (!batal) setState({ month, data, error: '' }); })
      .catch((err) => { if (!batal) setState({ month, data: null, error: err.message || 'Gagal menghitung verifikasi.' }); });
    return () => { batal = true; };
  }, [month]);

  const loading = state.month !== month;
  const { data, error } = state;

  const unduhPdf = async () => {
    setMengunduh(true);
    try {
      unduh(await api.downloadPrakicuPdf(month));
    } catch (err) {
      showToast(err.message || 'Gagal membuat PDF.', 'error');
    } finally {
      setMengunduh(false);
    }
  };

  const ada = !loading && data?.harian.length > 0;
  const kurang = !loading && data ? [
    data.tanpaPrakicu.length > 0 && `Prakicu belum ada: tanggal ${daftarTanggal(data.tanpaPrakicu)}.`,
    data.tanpaCh.length > 0 && `Curah hujan belum ada: tanggal ${daftarTanggal(data.tanpaCh)}.`,
  ].filter(Boolean) : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BulanPicker value={month} onChange={(m) => { setBuka(null); setMonth(m); }} max={options.today.slice(0, 7)} />
        <Button icon={Download} loading={mengunduh} disabled={!ada} onClick={unduhPdf}>Unduh PDF</Button>
      </div>

      {loading && <p className="text-sm text-slate-600" aria-live="polite">Menghitung verifikasi {namaBulan(month)}…</p>}
      {!loading && error && <p role="alert" className="rounded-xl border border-[#DD101A]/30 bg-[#DD101A]/5 px-4 py-3 text-sm font-semibold text-[#DD101A]">{error}</p>}

      {!loading && data && !ada && (
        <FormCard title={`Belum ada hasil untuk ${namaBulan(month)}`} icon={BarChart3}>
          <p className="text-sm text-slate-600">Verifikasi muncul setelah ada tanggal yang punya prakicu dan curah hujan.</p>
          {kurang.map((t) => <p key={t} className="mt-1 text-sm text-slate-600">{t}</p>)}
        </FormCard>
      )}

      {ada && (
        <>
          <FormCard title={`Ringkasan ${namaBulan(month)}`} subtitle={`${data.harian.length} hari diverifikasi · ${data.total.n} sampel`} icon={BarChart3}>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-3 xl:grid-cols-[repeat(3,minmax(0,1fr))_2fr]">
              {METRIK.map((m) => (
                <div key={m.key}>
                  <dt className="font-display text-xs font-semibold text-slate-600">{m.label}</dt>
                  <dd className="mt-0.5 font-display text-3xl font-semibold text-[#182168] tabular-nums">{persen(data.total[m.key], m.na)}</dd>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 sm:col-span-3 xl:col-span-1">
                {SEL.map((s) => (
                  <div key={s.key} className="flex items-baseline justify-between gap-2 border-b border-[#E6E7E8] pb-1 text-sm" title={s.arti}>
                    <dt className="text-slate-600">{s.label} ({s.key})</dt>
                    <dd className="font-bold text-[#182168] tabular-nums">{data.total[s.key]}</dd>
                  </div>
                ))}
              </div>
            </dl>
            <Catatan rows={[data.total]} />
            {kurang.length > 0 && (
              <div className="mt-4 flex gap-2 rounded-xl border border-[#FAC016]/50 bg-[#FAC016]/10 px-3 py-2 text-sm text-[#7a5a00]" role="status">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <div>{kurang.map((t) => <p key={t}>{t}</p>)}</div>
              </div>
            )}
          </FormCard>

          <FormCard title="Per forecaster" subtitle="Urut akurasi, lalu bias terdekat ke 100%, lalu threat score" icon={Users}>
            <div className="grid gap-6 2xl:grid-cols-2">
              <TabelRekap rows={data.forecaster} kolomNama="Forecaster" kolomJumlah="Hari dinas" jumlah="hari" />
              <Grafik rows={data.forecaster} judul="Perbandingan forecaster" />
            </div>
          </FormCard>

          <FormCard title="Per wilayah" subtitle="Urutan sama dengan tabel forecaster" icon={MapPin}>
            <div className="grid gap-6 2xl:grid-cols-2">
              <TabelRekap rows={data.wilayah} kolomNama="Kab/Kota" kolomJumlah="Sampel (n)" jumlah="n" />
              <Grafik rows={data.wilayah} judul="Perbandingan wilayah" />
            </div>
          </FormCard>

          <FormCard title="Rincian harian" subtitle="Buka tanggal untuk melihat prakiraan dan curah hujan tiap wilayah" icon={CalendarDays} padding="p-0">
            <div className="overflow-x-auto rounded-b-2xl">
              <table className="w-full border-collapse text-[13px] text-[#182168]">
                <thead className="bg-[#F5F7FA]">
                  <tr>
                    <th scope="col" className={`${TH} pl-5 text-left`}>Tanggal</th>
                    <th scope="col" className={`${TH} text-left`}>Forecaster</th>
                    {SEL.map((s) => <th key={s.key} scope="col" className={TH} title={`${s.label}: ${s.arti}`}>{s.key}</th>)}
                    <th scope="col" className={`${TH} pr-5`}>Akurasi (PC)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.harian.map((h) => (
                    <React.Fragment key={h.tgl}>
                      <tr className="border-t border-[#E6E7E8]">
                        <td className="py-1 pl-3 pr-2">
                          <button type="button" aria-expanded={buka === h.tgl} onClick={() => setBuka(buka === h.tgl ? null : h.tgl)} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold text-[#1A499A] hover:bg-[#1A499A]/10 whitespace-nowrap">
                            <ChevronDown size={14} className={buka === h.tgl ? '' : '-rotate-90'} aria-hidden="true" />{tanggalPendek(h.tgl)}
                          </button>
                        </td>
                        <td className="px-2 py-1.5">{h.forecaster}</td>
                        {SEL.map((s) => <td key={s.key} className={TD}>{h[s.key]}</td>)}
                        <td className={`${TD} pr-5 font-bold`}>{persen(h.pc)}</td>
                      </tr>
                      {buka === h.tgl && <tr><td colSpan={7} className="p-0"><RincianTanggal data={data} tgl={h.tgl} hasil={h.hasil} options={options} /></td></tr>}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </FormCard>
        </>
      )}
    </div>
  );
}
