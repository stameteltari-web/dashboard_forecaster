import React, { useMemo, useState } from 'react';
import { Button, fieldClass, PANEL_CLASS } from '@/components/form';
import { GEN_CODES, RAIN_CODES } from '@/utils/weeklyQuickInput';
import {
  parseBandaraCode,
  previewBandara,
  applyBandaraEntries,
  describePeriod,
  periodIsFilled,
} from '@/utils/bandaraQuickInput';

const SAMPLE_CODE = [
  'SEMUA 9KM 090-150/05-15KT FEW020',
  'PAGI 24-28 CB-B',
  'SIANG 29-32 CB-BT SCT018CB FEW020 +HR-HS P',
  'MALAM 26-29 B-BT 6-9KM 120-180/05-10KT',
  'DINI 23-26 CB 6000M',
].join('\n');

/**
 * Input Cepat Bandara — sandi singkat satu baris per periode.
 * Hanya mengisi state form; simpan tetap lewat tombol Simpan.
 */
export default function BandaraQuickInputModal({ isOpen, onClose, periods, onApply, showToast }) {
  const [code, setCode] = useState('');
  const parsed = useMemo(() => parseBandaraCode(code), [code]);
  const preview = useMemo(() => previewBandara(parsed.entries), [parsed]);

  if (!isOpen) return null;

  const apply = () => {
    if (!parsed.entries.length) return;
    const filled = preview.filter(p => periodIsFilled(periods[p.id])).map(p => p.label.split(' ')[0]);
    if (filled.length && !window.confirm(`Periode ${filled.join(', ')} sudah berisi. Timpa bagian yang ditulis di sandi?`)) return;
    onApply(applyBandaraEntries(periods, parsed.entries));
    showToast?.(`${preview.length} periode diisi dari sandi singkat. Periksa sebelum disimpan.`, 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-2xl shadow-2xl overflow-hidden border border-[#E6E7E8] flex flex-col">
        <div className="bg-[#182168] px-5 py-4 flex justify-between items-center shrink-0">
          <div>
            <h2 className="text-white font-display font-semibold text-base flex items-center gap-2">
              <i className="fas fa-bolt text-[#4D99D3]" aria-hidden="true" />
              Input Cepat Peringatan Bandara
            </h2>
            <p className="text-white/70 text-xs mt-0.5">
              Tulis satu baris per periode. Hasilnya masuk ke form; simpan tetap lewat tombol Simpan.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-white/70 hover:text-white transition" aria-label="Tutup">
            <i className="fas fa-times text-xl" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                rows={9}
                spellCheck={false}
                placeholder={SAMPLE_CODE}
                className={fieldClass({ mono: true, className: 'uppercase' })}
                aria-label="Sandi singkat Bandara"
              />
              <div className={`${PANEL_CLASS} p-3 text-xs text-slate-600 space-y-1.5`}>
                <p><b>Format per baris:</b> PERIODE… lalu bagian yang ingin diisi (urutan bebas). Bagian yang tidak ditulis tidak berubah; baris bawah menimpa bagian yang sama di baris atas.</p>
                <p><b>Periode:</b> PAGI · SIANG · MALAM · DINI · SEMUA (boleh beberapa, mis. <code>PAGI SIANG</code>)</p>
                <p><b>Suhu:</b> <code>24-28</code> · <b>Visibilitas:</b> <code>9KM</code>, <code>6-9KM</code>, <code>6000M</code>, <code>4000-8000M</code></p>
                <p><b>Cuaca:</b> {Object.entries(GEN_CODES).map(([c, v]) => `${c} ${v}`).join(' · ')} — rentang <code>CB-BT</code></p>
                <p><b>Angin:</b> <code>090-150/05-15KT</code>, <code>120/10KT</code>, <code>VRB/03-08KT</code> (VRB = arah dikosongkan)</p>
                <p><b>Awan:</b> <code>FEW020</code> <code>SCT018CB</code> <code>BKN015TCU</code> (tinggi dalam ratusan kaki → FEW 2000 FT)</p>
                <p>
                  <b>Hujan (awali +):</b> {Object.entries(RAIN_CODES).map(([c, v]) => `${c} ${v}`).join(' · ')} — mis. <code>+HR-HS</code>
                  {' '}· <b>P</b> petir · <b>A</b> angin kencang (hanya bersama hujan) · <b>NIL</b> tanpa hujan
                </p>
                <p>Rentang dibetulkan urutannya otomatis.</p>
                {!code.trim() && (
                  <Button variant="ghost" size="sm" icon="fas fa-paste" onClick={() => setCode(SAMPLE_CODE)}>Pakai contoh</Button>
                )}
              </div>
            </div>
            <div className={`${PANEL_CLASS} p-3 space-y-2 self-start`}>
              <h3 className="font-display text-sm font-semibold text-[#182168]">Pratinjau</h3>
              {parsed.errors.map(e => (
                <div key={e.line} className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
                  <b>Baris {e.line}</b> ({e.text}): {e.message} — tidak diterapkan.
                </div>
              ))}
              {preview.length ? (
                <ul className="text-xs divide-y divide-[#E6E7E8] bg-white rounded-lg border border-[#E6E7E8]">
                  {preview.map(p => (
                    <li key={p.id} className="px-2.5 py-2 flex gap-2">
                      <span className="font-semibold text-[#182168] w-28 shrink-0">{p.label}</span>
                      <span className="text-slate-700">{describePeriod(p.patch).join(' · ')}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500 italic">Belum ada baris yang terbaca.</p>
              )}
              <p className="text-xs text-slate-500">Hanya bagian yang ditulis yang diisi; periode yang tidak ditulis tidak berubah.</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-t border-[#E6E7E8] bg-[#F5F7FA] shrink-0">
          <p className="text-xs text-slate-600 flex-1 min-w-[200px]">
            {preview.length ? <>Akan mengisi <b>{preview.length} periode</b>.</> : 'Tulis sandi singkat.'}
          </p>
          <Button variant="secondary" onClick={onClose}>Batal</Button>
          <Button variant="success" icon="fas fa-check-double" disabled={!preview.length} onClick={apply}>Terapkan ke Form</Button>
        </div>
      </div>
    </div>
  );
}
