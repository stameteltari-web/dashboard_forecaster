import React, { useEffect, useMemo, useState } from 'react';
import api from '@/api/client';
import { Button, SegmentedTabs, fieldClass, PANEL_CLASS } from '@/components/form';
import WeatherPills from './WeatherPills';
import { islandGroups, weatherOptions, rainOptions, formatDateID } from '@/utils/wilayahHelpers';
import {
  PERIODS,
  GEN_CODES,
  RAIN_CODES,
  ISLAND_CODES,
  buildCell,
  sortRange,
  describeCell,
  isCellFilled,
  parseWeeklyCode,
  previewEntries,
  applyEntries,
  copyPeriod,
  periodHasData,
  weatherDataHasAny,
  fromPrevious,
  islandLabel,
} from '@/utils/weeklyQuickInput';

const PERIOD_LABEL = { p1: 'Periode I', p2: 'Periode II' };
const emptyCond = () => ({ genA: '-', genB: '-', rainOn: false, rainA: '-', rainB: '-', petir: false, angin: false });
const key = (island, period) => `${island}:${period}`;

/** Klik pill: ke-1 = A, ke-2 = B (diurutkan menurut bobot), klik ulang nilai terpilih = lepas, ke-3 = mulai ulang. */
function togglePill(a, b, val, options) {
  if (!a || a === '-') return { a: val, b: '-' };
  if (val === a) return b && b !== '-' ? { a: b, b: '-' } : { a: '-', b: '-' };
  if (val === b) return { a, b: '-' };
  if (!b || b === '-') return sortRange(a, val, options);
  return { a: val, b: '-' };
}

const ISLAND_CODE_BY_ID = Object.fromEntries(Object.entries(ISLAND_CODES).map(([c, id]) => [id, c]));
const SAMPLE_CODE = 'PT 1 CB-BT +HR-HS P\nPT 2 B-BT +HR\nROTE SABU CB-B\nFLORES ADS ALP CB-BT +HR-HL P A';

function CellGrid({ weatherData, highlight = new Set() }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left font-display text-slate-600">
            <th className="py-1.5 pr-2 font-semibold">Pulau</th>
            {PERIODS.map(p => <th key={p} className="py-1.5 px-2 font-semibold">{PERIOD_LABEL[p]}</th>)}
          </tr>
        </thead>
        <tbody>
          {islandGroups.map(g => (
            <tr key={g.id} className="border-t border-[#E6E7E8]">
              <td className="py-1.5 pr-2 font-semibold text-[#182168] whitespace-nowrap">{g.short}</td>
              {PERIODS.map(p => {
                const cell = weatherData?.[g.id]?.[p];
                const hit = highlight.has(key(g.id, p));
                return (
                  <td key={p} className={`py-1.5 px-2 ${hit ? 'text-[#2E7D32] font-semibold' : isCellFilled(cell) ? 'text-slate-700' : 'text-slate-400 italic'}`}>
                    {hit && <i className="fas fa-check mr-1" aria-hidden="true" />}
                    {describeCell(cell)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function WeeklyQuickInputModal({ isOpen, onClose, weatherData, onApply, date, periodLabels, showToast }) {
  const [tab, setTab] = useState('kondisi');
  const [cond, setCond] = useState(emptyCond);
  const [targets, setTargets] = useState(() => new Set());
  const [applied, setApplied] = useState(() => new Set());
  const [code, setCode] = useState('');
  const [prev, setPrev] = useState({ loading: false, loaded: false, data: null, error: '' });
  const [prevMode, setPrevMode] = useState('shift');

  useEffect(() => {
    if (!isOpen) return;
    setTab('kondisi');
    setCond(emptyCond());
    setTargets(new Set());
    setApplied(new Set());
    setCode('');
    setPrev({ loading: false, loaded: false, data: null, error: '' });
    setPrevMode('shift');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || tab !== 'sebelumnya' || prev.loaded || prev.loading || !date) return;
    setPrev(p => ({ ...p, loading: true }));
    api.getPreviousWeekly(date)
      .then(res => setPrev({ loading: false, loaded: true, data: res?.exists ? res.data : null, error: '' }))
      .catch(err => setPrev({ loading: false, loaded: true, data: null, error: err.message || 'Gagal memuat' }));
  }, [isOpen, tab, prev.loaded, prev.loading, date]);

  const parsed = useMemo(() => parseWeeklyCode(code), [code]);
  const codePreview = useMemo(() => previewEntries(parsed.entries), [parsed]);
  const prevResult = useMemo(
    () => (prev.data?.weatherData ? fromPrevious(prev.data.weatherData, prevMode) : null),
    [prev.data, prevMode]
  );

  if (!isOpen) return null;

  const cell = buildCell(cond);
  const condFilled = isCellFilled(cell);

  const toggleTarget = (k) => setTargets(prevSet => {
    const next = new Set(prevSet);
    if (next.has(k)) next.delete(k); else next.add(k);
    return next;
  });
  const setAllTargets = (on, period = null) => setTargets(prevSet => {
    const next = new Set(prevSet);
    islandGroups.forEach(g => PERIODS.forEach(p => {
      if (period && p !== period) return;
      if (on) next.add(key(g.id, p)); else next.delete(key(g.id, p));
    }));
    return next;
  });

  const applyCondition = () => {
    const entries = [...targets].map(k => {
      const [island, period] = k.split(':');
      return { island, period, cell };
    });
    onApply(applyEntries(weatherData, entries));
    setApplied(prevSet => new Set([...prevSet, ...targets]));
    showToast?.(`Kondisi diterapkan ke ${entries.length} isian. Pilih pulau lain untuk kondisi berikutnya.`, 'success');
    setTargets(new Set());
  };

  const copyAllP1toP2 = () => {
    if (!periodHasData(weatherData, 'p1')) {
      showToast?.('Periode I masih kosong.', 'info');
      return;
    }
    if (periodHasData(weatherData, 'p2') && !window.confirm('Isian Periode II semua pulau akan diganti dengan isian Periode I. Lanjutkan?')) return;
    onApply(copyPeriod(weatherData, 'p1', 'p2'));
    setApplied(prevSet => new Set([...prevSet, ...islandGroups.map(g => key(g.id, 'p2'))]));
    showToast?.('Periode I disalin ke Periode II.', 'success');
  };

  const applyCode = () => {
    if (!parsed.entries.length) return;
    onApply(applyEntries(weatherData, parsed.entries));
    showToast?.(`${codePreview.length} isian diterapkan dari sandi singkat.`, 'success');
    onClose();
  };

  const applyPrevious = () => {
    if (!prevResult) return;
    if (weatherDataHasAny(weatherData) && !window.confirm(`Isian cuaca semua pulau akan diganti dengan prospek ${formatDateID(new Date(prev.data.tglId))}. Lanjutkan?`)) return;
    onApply(prevResult);
    showToast?.(`Isian pulau dimuat dari prospek ${formatDateID(new Date(prev.data.tglId))}. Periksa dan sesuaikan sebelum disimpan.`, 'info');
    onClose();
  };

  const tabs = [
    { id: 'kondisi', label: 'Per Kondisi', icon: 'fas fa-layer-group', dot: applied.size ? '#60A945' : undefined },
    { id: 'sandi', label: 'Sandi Singkat', icon: 'fas fa-keyboard', dot: parsed.entries.length ? '#60A945' : undefined },
    { id: 'sebelumnya', label: 'Prospek Sebelumnya', icon: 'fas fa-history' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-2xl shadow-2xl overflow-hidden border border-[#E6E7E8] flex flex-col">
        <div className="bg-[#182168] px-5 py-4 flex justify-between items-center shrink-0">
          <div>
            <h2 className="text-white font-display font-semibold text-base flex items-center gap-2">
              <i className="fas fa-bolt text-[#4D99D3]" aria-hidden="true" />
              Input Cepat Prospek Mingguan
            </h2>
            <p className="text-white/70 text-xs mt-0.5">
              Isi cuaca beberapa pulau sekaligus. Hasilnya masuk ke form; simpan tetap lewat tombol Simpan.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-white/70 hover:text-white transition" aria-label="Tutup">
            <i className="fas fa-times text-xl" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[#E6E7E8] shrink-0">
          <SegmentedTabs items={tabs} value={tab} onChange={setTab} size="sm" />
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {tab === 'kondisi' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className={`${PANEL_CLASS} p-4 space-y-3 self-start`}>
                <h3 className="font-display text-sm font-semibold text-[#182168]">1. Kondisi</h3>
                <div className="space-y-1.5">
                  <span className="text-xs font-display font-semibold text-slate-600">Cuaca umumnya</span>
                  <WeatherPills
                    selectedA={cond.genA}
                    selectedB={cond.genB}
                    onChange={(v) => { const r = togglePill(cond.genA, cond.genB, v, weatherOptions); setCond(c => ({ ...c, genA: r.a, genB: r.b })); }}
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-display font-semibold text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cond.rainOn}
                    onChange={(e) => setCond(c => ({ ...c, rainOn: e.target.checked }))}
                    className="w-3.5 h-3.5 rounded accent-[#60A945]"
                  />
                  Potensi hujan
                </label>
                {cond.rainOn && (
                  <>
                    <WeatherPills
                      isRain
                      selectedA={cond.rainA}
                      selectedB={cond.rainB}
                      onChange={(v) => { const r = togglePill(cond.rainA, cond.rainB, v, rainOptions); setCond(c => ({ ...c, rainA: r.a, rainB: r.b })); }}
                    />
                    <div className="flex gap-4 text-xs font-semibold text-slate-600">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={cond.petir} onChange={(e) => setCond(c => ({ ...c, petir: e.target.checked }))} className="w-3.5 h-3.5 accent-amber-500" />
                        Petir
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={cond.angin} onChange={(e) => setCond(c => ({ ...c, angin: e.target.checked }))} className="w-3.5 h-3.5 accent-[#1A499A]" />
                        Angin kencang
                      </label>
                    </div>
                  </>
                )}
                <div className="rounded-lg bg-white border border-[#E6E7E8] px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-500 mr-1">Hasil:</span>
                  <span className={condFilled ? 'font-semibold text-[#1A499A]' : 'text-slate-400 italic'}>{describeCell(cell)}</span>
                  {cond.rainOn && (!cond.rainA || cond.rainA === '-') && (
                    <span className="block text-amber-700 mt-1">Pilih intensitas hujan, atau matikan potensi hujan.</span>
                  )}
                </div>
              </div>

              <div className={`${PANEL_CLASS} p-4 space-y-3 self-start`}>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-sm font-semibold text-[#182168] mr-auto">2. Terapkan ke</h3>
                  <Button variant="ghost" size="sm" onClick={() => setAllTargets(true)}>Semua</Button>
                  <Button variant="ghost" size="sm" onClick={() => setAllTargets(false)}>Kosongkan</Button>
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="font-display text-slate-600">
                      <th className="text-left py-1 font-semibold">Pulau</th>
                      {PERIODS.map(p => (
                        <th key={p} className="py-1 font-semibold">
                          <button type="button" className="hover:text-[#1A499A]" title={`Pilih semua ${PERIOD_LABEL[p]}`} onClick={() => setAllTargets(true, p)}>
                            {PERIOD_LABEL[p]}
                          </button>
                          <span className="block text-[11px] font-medium text-slate-500">{periodLabels?.[p]?.label || ''}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {islandGroups.map(g => (
                      <tr key={g.id} className="border-t border-[#E6E7E8]">
                        <td className="py-1.5 font-semibold text-[#182168]">{g.label}</td>
                        {PERIODS.map(p => {
                          const k = key(g.id, p);
                          return (
                            <td key={p} className="py-1.5 text-center">
                              <label className="inline-flex items-center gap-1 cursor-pointer">
                                <input type="checkbox" checked={targets.has(k)} onChange={() => toggleTarget(k)} className="w-4 h-4 accent-[#1A499A]" aria-label={`${g.label} ${PERIOD_LABEL[p]}`} />
                                {applied.has(k) && <i className="fas fa-check text-[#60A945] text-[11px]" title="Sudah diisi lewat Input Cepat" aria-hidden="true" />}
                              </label>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button variant="secondary" size="sm" icon="fas fa-copy" onClick={copyAllP1toP2}>Salin semua Periode I → II</Button>
                </div>
              </div>

              <div className={`${PANEL_CLASS} p-4 lg:col-span-2`}>
                <h3 className="font-display text-sm font-semibold text-[#182168] mb-2">Isian form saat ini</h3>
                <CellGrid weatherData={weatherData} highlight={applied} />
              </div>
            </div>
          )}

          {tab === 'sandi' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <textarea
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  rows={10}
                  spellCheck={false}
                  placeholder={SAMPLE_CODE}
                  className={fieldClass({ mono: true, className: 'uppercase' })}
                />
                <div className={`${PANEL_CLASS} p-3 text-xs text-slate-600 space-y-1.5`}>
                  <p><b>Format per baris:</b> PULAU [1|2] UMUMNYA [+HUJAN] [P] [A] — tanpa 1/2 berarti kedua periode; baris bawah menimpa baris atas.</p>
                  <p>
                    <b>Pulau:</b>{' '}
                    {islandGroups.map(g => `${ISLAND_CODE_BY_ID[g.id]} ${g.short}`).join(' · ')} · SEMUA (nama boleh disingkat min. 3 huruf)
                  </p>
                  <p>
                    <b>Umumnya:</b>{' '}
                    {Object.entries(GEN_CODES).map(([c, v]) => `${c} ${v}`).join(' · ')}
                  </p>
                  <p>
                    <b>Hujan (awali +):</b>{' '}
                    {Object.entries(RAIN_CODES).map(([c, v]) => `${c} ${v}`).join(' · ')} · <b>P</b> petir · <b>A</b> angin kencang
                  </p>
                  <p>Rentang ditulis A-B, mis. <code>CB-BT</code>, <code>+HR-HS</code>; urutan dibetulkan otomatis.</p>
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
                {codePreview.length ? (
                  <ul className="text-xs divide-y divide-[#E6E7E8] bg-white rounded-lg border border-[#E6E7E8]">
                    {codePreview.map(e => (
                      <li key={key(e.island, e.period)} className="px-2.5 py-1.5 flex gap-2">
                        <span className="font-semibold text-[#182168] w-28 shrink-0">{islandLabel(e.island)} · {e.period === 'p1' ? 'I' : 'II'}</span>
                        <span className="text-slate-700">{describeCell(e.cell)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 italic">Belum ada baris yang terbaca.</p>
                )}
                <p className="text-xs text-slate-500">Pulau/periode yang tidak ditulis tidak berubah.</p>
              </div>
            </div>
          )}

          {tab === 'sebelumnya' && (
            <div className="space-y-3">
              {!date && <p className="text-sm text-slate-600">Pilih tanggal form dulu.</p>}
              {prev.loading && <p className="text-sm text-slate-600"><i className="fas fa-spinner fa-spin mr-1" aria-hidden="true" />Memuat prospek sebelumnya…</p>}
              {prev.error && <p className="text-sm text-red-700">Gagal memuat: {prev.error}</p>}
              {prev.loaded && !prev.error && !prev.data && <p className="text-sm text-slate-600">Belum ada prospek Mingguan sebelum tanggal ini.</p>}
              {prev.data && (
                <>
                  <p className="text-sm text-slate-700">
                    Prospek terakhir sebelum {formatDateID(new Date(date))}:{' '}
                    <b>{formatDateID(new Date(prev.data.tglId))}</b>{prev.data.forecaster ? ` (${prev.data.forecaster})` : ''}
                  </p>
                  {!prev.data.weatherData ? (
                    <p className="text-sm text-amber-700">Data lama tanpa isian per pulau — tidak bisa dimuat.</p>
                  ) : (
                    <>
                      <div className="flex flex-col sm:flex-row gap-2 text-sm">
                        {[
                          { id: 'shift', label: 'Geser periode', hint: 'Periode II lama → Periode I; Periode II dikosongkan' },
                          { id: 'exact', label: 'Salin persis', hint: 'Periode I → I, Periode II → II' },
                        ].map(o => (
                          <label key={o.id} className={`${PANEL_CLASS} flex-1 p-3 flex gap-2 cursor-pointer ${prevMode === o.id ? 'ring-2 ring-[#1A499A]/40 bg-white' : ''}`}>
                            <input type="radio" name="prevMode" checked={prevMode === o.id} onChange={() => setPrevMode(o.id)} className="accent-[#1A499A] mt-0.5" />
                            <span>
                              <span className="font-display font-semibold text-[#182168] block">{o.label}</span>
                              <span className="text-xs text-slate-600">{o.hint}</span>
                            </span>
                          </label>
                        ))}
                      </div>
                      <div className={`${PANEL_CLASS} p-3`}>
                        <h3 className="font-display text-sm font-semibold text-[#182168] mb-2">Hasil di form</h3>
                        <CellGrid weatherData={prevResult} />
                      </div>
                      <p className="text-xs text-slate-500">Pantauan dan peringatan tidak ikut dimuat (pakai Cari Template → input terakhir).</p>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-t border-[#E6E7E8] bg-[#F5F7FA] shrink-0">
          <p className="text-xs text-slate-600 flex-1 min-w-[200px]">
            {tab === 'kondisi' && (targets.size
              ? <>Akan menimpa <b>{targets.size} isian</b>. Modal tetap terbuka untuk kondisi berikutnya.</>
              : 'Pilih kondisi, lalu centang pulau & periode.')}
            {tab === 'sandi' && (codePreview.length ? <>Akan menimpa <b>{codePreview.length} isian</b>.</> : 'Tulis sandi singkat.')}
            {tab === 'sebelumnya' && (prevResult ? 'Semua isian pulau akan diganti.' : '')}
          </p>
          {tab === 'kondisi' && (
            <>
              <Button variant="secondary" onClick={onClose}>{applied.size ? 'Selesai' : 'Batal'}</Button>
              <Button variant="success" icon="fas fa-check-double" disabled={!targets.size || !condFilled} onClick={applyCondition}>
                Terapkan ke {targets.size || ''} isian
              </Button>
            </>
          )}
          {tab === 'sandi' && (
            <>
              <Button variant="secondary" onClick={onClose}>Batal</Button>
              <Button variant="success" icon="fas fa-check-double" disabled={!codePreview.length} onClick={applyCode}>Terapkan ke Form</Button>
            </>
          )}
          {tab === 'sebelumnya' && (
            <>
              <Button variant="secondary" onClick={onClose}>Batal</Button>
              <Button variant="success" icon="fas fa-download" disabled={!prevResult} onClick={applyPrevious}>Muat ke Form</Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
