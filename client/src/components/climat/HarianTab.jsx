import React from 'react';
import { CalendarDays } from 'lucide-react';
import { tanggalPendek } from '@/utils/prakicuHelpers';
import { tampil, ubahKoreksi } from '@/utils/climatHelpers';
import { FormCard } from '@/components/form';
import SelNilai from './SelNilai';

/** Nilai per hari (WITA) hasil olahan data per jam; tiap sel bisa dikoreksi. */
export default function HarianTab({ options, hasil, draf, setDraf, bisaIsi }) {
  const ubah = (tgl, id, nilai, hapus) => setDraf((d) => ({ ...d, koreksi: ubahKoreksi(d.koreksi, tgl, id, nilai, hapus) }));
  const jumlahKoreksi = Object.values(draf.koreksi).reduce((n, r) => n + Object.keys(r).length, 0);

  const keyDown = (e) => {
    const sel = e.target.dataset?.sel;
    const arah = { Enter: 1, ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!sel || !arah) return;
    e.preventDefault();
    const [y, x] = sel.split('-').map(Number);
    document.querySelector(`[data-sel="${y + arah}-${x}"]`)?.focus();
  };

  return (
    <FormCard
      title="Data harian"
      subtitle={jumlahKoreksi ? `${jumlahKoreksi} sel dikoreksi (kuning)` : 'Rata-rata harian dari 8 pengamatan, 02.00 sampai 23.00 WITA'}
      icon={CalendarDays}
      padding="p-0"
    >
      <div className="max-h-[72vh] overflow-auto" onKeyDown={keyDown}>
        <table className="w-full border-collapse text-[#182168]">
          <thead className="sticky top-0 z-20 bg-[#F5F7FA] font-display text-xs">
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-[#F5F7FA] px-3 py-2">Tgl</th>
              {options.harian.map((p) => <th key={p.id} scope="col" title={p.nama} className="px-1 py-2 whitespace-nowrap">{p.label} <span className="font-medium text-slate-600">({p.satuan})</span></th>)}
              <th scope="col" className="px-2 py-2">Guntur</th>
            </tr>
          </thead>
          <tbody>
            {hasil.hari.map((h, y) => {
              const kor = draf.koreksi[h.tgl] || {};
              const ragu = h.tsRagu.length > 0 && !('ts' in kor);
              return (
                <tr key={h.tgl} className="border-t border-[#E6E7E8]">
                  <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-0.5 text-right font-semibold tabular-nums">{Number(h.tgl.slice(8))}</th>
                  {options.harian.map((p, x) => {
                    const dikoreksi = p.id in kor;
                    const hitungan = tampil(h.nilai[p.id]);
                    return (
                      <td key={p.id} className="p-0.5">
                        <SelNilai
                          data-sel={`${y}-${x}`}
                          label={`${p.nama}, ${tanggalPendek(h.tgl)}`}
                          title={dikoreksi ? `Hitungan: ${hitungan}` : p.id === 'r' && h.ttu ? 'Ada hujan tidak terukur (8888), dihitung 0 mm' : undefined}
                          param={p}
                          teks={tampil(dikoreksi ? kor[p.id] : h.nilai[p.id])}
                          dikoreksi={dikoreksi}
                          nonaktif={!bisaIsi}
                          onUbah={(b) => ubah(h.tgl, p.id, b.nilai, b.kosong)}
                          className="w-full min-w-[4rem]"
                        />
                      </td>
                    );
                  })}
                  <td className="p-0.5">
                    <select
                      aria-label={`Hari guntur, ${tanggalPendek(h.tgl)}`}
                      title={h.tsRagu.length ? `Tercatat ${h.tsRagu.join(' dan ')}` : undefined}
                      disabled={!bisaIsi}
                      value={ragu ? '?' : h.dipakai.ts === null ? '/' : h.dipakai.ts ? 'ya' : 'tidak'}
                      onChange={(e) => {
                        const nilai = { ya: true, tidak: false, '/': null }[e.target.value];
                        ubah(h.tgl, 'ts', nilai, nilai === h.nilai.ts && !h.tsRagu.length);
                      }}
                      className={`w-full min-w-[6rem] rounded-lg border px-1.5 py-1 text-[13px] font-semibold outline-none focus:border-[#1A499A] ${ragu || 'ts' in kor ? 'border-amber-400 !bg-amber-50' : 'border-[#E6E7E8] bg-white'} ${h.dipakai.ts ? 'text-[#a8410c]' : 'text-[#182168]'}`}
                    >
                      {ragu && <option value="?" disabled>Tentukan</option>}
                      <option value="tidak">Tidak</option>
                      <option value="ya">Ya</option>
                      <option value="/">Tidak ada data</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-[#E6E7E8] px-5 py-3 text-xs text-slate-600">
        Kosongkan sel untuk kembali ke hitungan. <b>/</b> = tidak ada data. Hujan dihitung dari 06.00 UTC sampai 06.00 UTC esoknya; matahari dibaca dari laporan 00 UTC esoknya. Hari guntur otomatis dari ww 17 dan 91–99.
      </p>
    </FormCard>
  );
}
