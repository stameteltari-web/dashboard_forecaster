import React, { useMemo, useState } from 'react';
import { Button, Field, SegmentedTabs, fieldClass, PANEL_CLASS } from '@/components/form';
import { parseLewotobiText, placeKey } from '@/utils/lewotobiTextParser';
import { cuacaText, tanggalPanjang } from '@/utils/lewotobiNarrative';

const LEARNED_KEY = 'lewotobi:lokasi:v1'; // nama lokasi → kecamatan pilihan forecaster, di browser ini
const readLearned = () => {
  try { return JSON.parse(localStorage.getItem(LEARNED_KEY)) || {}; } catch { return {}; }
};

/** Hasil baca → baris ringkas [label, isi]. */
function describe(r, intensitas) {
  const i = r.input;
  const waktu = [r.date && tanggalPanjang(r.date), r.jamMulai && `${r.jamMulai} WITA`, r.durasiJam && `${r.durasiJam} jam`].filter(Boolean).join(' · ');
  if (r.mode === 'NORMAL') {
    return [
      ['Waktu', waktu || 'Tidak disebut; mengikuti form'],
      ['Cuaca', cuacaText(i.cuacaA, i.cuacaB) || 'Tidak terbaca'],
      ['Kecamatan', i.kecNormal.join(', ') || 'Tidak disebut; dipakai bawaan'],
      ['Rekomendasi', r.rekBawaan ? 'Sama dengan bawaan' : `${r.asli.rekomendasi.length} poin dari teks`],
    ];
  }
  const label = (lv) => { const x = intensitas.find((it) => it.level === lv); return x ? `${x.label} (${lv.charAt(0)}${lv.slice(1).toLowerCase()})` : lv; };
  const kec = i.levelMode === 'perKec' ? i.kecPd.map((k) => `${k}: ${label(i.kecLevel[k])}`).join('; ') : i.kecPd.join(', ');
  return [
    ['Waktu', waktu || 'Tidak disebut; mengikuti form'],
    ['Intensitas', i.levelMode === 'perKec' ? 'Berbeda per kecamatan' : label(intensitas.find((x) => x.id === i.intensitas)?.level || '') || 'Tidak terbaca'],
    ['Disertai', [i.petir && 'kilat/petir', i.angin && 'angin kencang'].filter(Boolean).join(', ') || 'Tidak disebut'],
    ['Kecamatan', kec || 'Tidak terbaca'],
    ['Rincian lokasi', i.rincian || 'Tidak disebut'],
    ['Awan dari', i.arah ? `${i.arah}, ${i.kecepatan}` : 'Tidak disebut'],
    ['Dampak', i.dampak.join(', ') || 'Tidak disebut'],
    (r.asli.dampak && ['Lokasi dampak', [i.dampakLokasiMode === 'custom' ? i.dampakKecamatan.join(', ') : 'Sama dengan kecamatan terdampak', i.dampakRincian].filter(Boolean).join('; ')]),
    ['Rekomendasi', r.rekBawaan ? 'Sama dengan bawaan' : `${r.asli.rekomendasi.length} poin dari teks`],
  ].filter(Boolean);
}

/**
 * Tempel teks Info Cuaca yang sudah jadi (Normal atau PD) → isian form.
 * Hanya mengisi form; simpan tetap lewat tombol Simpan. onApply(hasil, { asli, baru }).
 */
export default function LewotobiTextModal({ isOpen, onClose, options, editing, isDirty, today, onApply }) {
  const [text, setText] = useState('');
  const [asli, setAsli] = useState(false);
  const [baru, setBaru] = useState(true);
  const [learned, setLearned] = useState(readLearned);

  const settings = options?.settings;
  const groups = useMemo(() => settings?.kecamatanGroups || [], [settings]);
  const intensitas = options?.intensitas || [];
  const parseOpts = useMemo(() => ({
    groups, intensitas: options?.intensitas, dampak: options?.dampak, arah: options?.arah, settings, today,
  }), [groups, options, settings, today]);
  const result = useMemo(() => parseLewotobiText(text, { ...parseOpts, learned }), [text, parseOpts, learned]);
  // Nama yang sudah dipilihkan kecamatannya tetap tampil supaya pilihannya bisa diganti.
  const unknown = useMemo(() => parseLewotobiText(text, { ...parseOpts, learned: {} })?.unknown || [], [text, parseOpts]);

  if (!isOpen) return null;

  const choose = (name, kecamatan) => setLearned((prev) => {
    const next = { ...prev };
    if (kecamatan) next[placeKey(name)] = kecamatan; else delete next[placeKey(name)];
    return next;
  });

  const apply = () => {
    if (!result) return;
    if (isDirty && !window.confirm('Isian form yang belum disimpan akan diganti dengan isi teks ini. Lanjutkan?')) return;
    try { localStorage.setItem(LEARNED_KEY, JSON.stringify(learned)); } catch { /* penyimpanan browser penuh/diblokir: pilihan tidak diingat */ }
    onApply(result, { asli, baru: !editing || baru });
    setText('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#182168]/60 p-3 sm:p-4" role="dialog" aria-modal="true" aria-label="Tempel teks Info Cuaca Lewotobi"
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#E6E7E8] bg-white shadow-xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E6E7E8] px-5 py-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#182168]"><i className="fas fa-paste mr-2 text-[#1A499A]" aria-hidden="true" />Tempel Teks</h2>
            <p className="mt-0.5 text-xs text-slate-600">Teks Normal atau Cuaca Buruk (PD) dikenali otomatis. Hasilnya masuk ke form dan belum disimpan.</p>
          </div>
          <Button variant="ghost" size="sm" icon="fas fa-times" onClick={onClose} aria-label="Tutup" />
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-2">
          <Field label="Teks info cuaca" htmlFor="lw-tempel" hint="Dari Word atau WhatsApp, termasuk Potensi Dampak dan Rekomendasi.">
            <textarea id="lw-tempel" rows={16} value={text} onChange={(e) => setText(e.target.value)} autoFocus spellCheck={false} className={fieldClass()}
              placeholder="Kondisi Cuaca di sekitar wilayah Gunung Lewotobi Laki-Laki Kecamatan …: Cerah Berawan – Berawan Tebal." />
          </Field>

          <div className="min-w-0 space-y-3">
            {!result ? (
              <p className={`${PANEL_CLASS} p-4 text-sm text-slate-600`}>
                {text.trim() ? 'Teks tidak dikenali sebagai info cuaca Lewotobi. Pastikan kalimat kondisi cuacanya ikut ditempel.' : 'Hasil baca tampil di sini setelah teks ditempel.'}
              </p>
            ) : (
              <>
                <div className="overflow-hidden rounded-xl border border-[#E6E7E8]">
                  <p className="border-b border-[#E6E7E8] px-3 py-2 font-display text-sm font-semibold text-[#182168]">
                    <i className={`mr-2 ${result.mode === 'PD' ? 'fas fa-cloud-showers-heavy text-[#DD101A]' : 'fas fa-cloud-sun text-[#1A499A]'}`} aria-hidden="true" />
                    {result.mode === 'PD' ? 'Cuaca Buruk (PD)' : 'Normal'}
                  </p>
                  <dl className="divide-y divide-[#E6E7E8] text-sm">
                    {describe(result, intensitas).map(([k, v]) => (
                      <div key={k} className="flex gap-3 px-3 py-1.5">
                        <dt className="w-28 shrink-0 text-slate-600">{k}</dt>
                        <dd className="min-w-0 text-[#182168]">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {unknown.length > 0 && (
                  <div className={`${PANEL_CLASS} space-y-2 p-3`}>
                    <p className="text-sm text-[#182168]"><b>Lokasi tidak ada di daftar.</b> Pilih kecamatannya; pilihan ini diingat di browser ini.</p>
                    {unknown.map((name) => (
                      <label key={name} className="flex flex-wrap items-center gap-2 text-sm text-[#182168]">
                        <span className="w-32 shrink-0 truncate font-semibold" title={name}>{name}</span>
                        <select value={learned[placeKey(name)] || ''} onChange={(e) => choose(name, e.target.value)} className={`${fieldClass({ size: 'sm' })} max-w-[260px]`}>
                          <option value="">{result.mode === 'PD' ? 'Tulis di rincian lokasi saja' : 'Abaikan'}</option>
                          {groups.map((g) => (
                            <optgroup key={g.kabupaten} label={g.kabupaten}>
                              {(g.kecamatan || []).map((k) => <option key={k} value={k}>{k}</option>)}
                            </optgroup>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                )}

                {(result.warnings.length > 0 || result.corrections.length > 0 || result.notes.length > 0) && (
                  <ul className="space-y-1 rounded-xl border border-[#FAC016]/60 bg-[#FAC016]/15 px-3 py-2 text-sm text-[#7F4924]">
                    {result.warnings.map((w) => <li key={w}><i className="fas fa-exclamation-triangle mr-2" aria-hidden="true" />{w}</li>)}
                    {result.corrections.length > 0 && (
                      <li><i className="fas fa-spell-check mr-2" aria-hidden="true" />Ejaan dibetulkan: {result.corrections.map((c) => `${c.from} → ${c.to}`).join(', ')}.</li>
                    )}
                    {result.notes.map((n) => <li key={n}><i className="fas fa-info-circle mr-2" aria-hidden="true" />{n}</li>)}
                  </ul>
                )}

                <Field label="Kalimat di dokumen" hint={asli ? 'Kalimat tidak ikut berubah bila isian form diubah.' : 'Kalimat baku portal, mengikuti isian form.'}>
                  <SegmentedTabs size="sm" value={asli ? 'asli' : 'rangkai'} onChange={(v) => setAsli(v === 'asli')}
                    items={[{ id: 'rangkai', label: 'Rangkai dari isian' }, { id: 'asli', label: 'Pakai teks asli' }]} />
                </Field>
                {editing && (
                  <Field label="Terbitan" hint={baru ? 'Terbitan yang sedang dibuka tidak berubah.' : 'Saat disimpan, isi terbitan yang sedang dibuka diganti.'}>
                    <SegmentedTabs size="sm" value={baru ? 'baru' : 'ganti'} onChange={(v) => setBaru(v === 'baru')}
                      items={[{ id: 'baru', label: 'Terbitan baru' }, { id: 'ganti', label: 'Ganti terbitan ini' }]} />
                  </Field>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-[#E6E7E8] px-5 py-3">
          <Button variant="secondary" onClick={onClose}>Batal</Button>
          <Button variant="primary" icon="fas fa-arrow-right" disabled={!result} onClick={apply}>Isi ke Form</Button>
        </div>
      </div>
    </div>
  );
}
