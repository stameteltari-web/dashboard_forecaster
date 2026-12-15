import React, { useState, useEffect, useRef } from 'react';
import { Button, SegmentedTabs, fieldClass, PANEL_CLASS } from '@/components/form';
import {
  BULK_CATEGORIES,
  ISLAND_CODES,
  parseBulkLevelInputs,
  parseBulkWarningText,
} from '../../utils/bulkWilayahParser';

// Warna level mengikuti palet BMKG (skill bmkg-form-ui / bmkg-key-visual).
const LEVEL_STYLE = {
  waspada: { dot: '#FAC016', label: 'Waspada', sub: 'Hujan Sedang-Lebat' },
  siaga: { dot: '#F36821', label: 'Siaga', sub: 'Hujan Lebat-Sangat Lebat' },
  awas: { dot: '#DD101A', label: 'Awas', sub: 'Hujan Sangat Lebat-Ekstrem' },
  angin: { dot: '#4D99D3', label: 'Angin Kencang', sub: '' },
};
const LEVEL_IDS = BULK_CATEGORIES.map(c => c.id);
const DAYS = [1, 2, 3];

const emptyLevels = () => ({ waspada: '', siaga: '', awas: '', angin: '' });
const emptyLevelTexts = () => ({ 1: emptyLevels(), 2: emptyLevels(), 3: emptyLevels() });
const emptyNarasi = () => ({ 1: '', 2: '', 3: '' });

function KabChips({ kabs }) {
  if (!kabs?.length) return <span className="text-xs text-slate-500 italic">Belum ada wilayah</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {kabs.map(kab => (
        <span key={kab} className="px-2 py-0.5 bg-white border border-[#E6E7E8] rounded-full text-xs font-semibold text-[#182168]">
          {kab}
        </span>
      ))}
    </div>
  );
}

export default function BulkInputModal({ isOpen, onClose, onApply, activeDay: defaultDay }) {
  // Mode berlaku per hari: Hari 1 boleh Per Tingkat, Hari 2 Tempel Narasi.
  const [modes, setModes] = useState({ 1: 'tingkat', 2: 'tingkat', 3: 'tingkat' });
  const [day, setDay] = useState(1);
  const [levelTexts, setLevelTexts] = useState(emptyLevelTexts);
  const [narasiTexts, setNarasiTexts] = useState(emptyNarasi);
  const [showGuide, setShowGuide] = useState(true);
  const [focusLevel, setFocusLevel] = useState('waspada');
  const inputRefs = useRef({});

  // Reset saat modal dibuka
  useEffect(() => {
    if (isOpen) {
      setModes({ 1: 'tingkat', 2: 'tingkat', 3: 'tingkat' });
      setDay(defaultDay || 1);
      setLevelTexts(emptyLevelTexts());
      setNarasiTexts(emptyNarasi());
      setFocusLevel('waspada');
    }
  }, [isOpen, defaultDay]);

  if (!isOpen) return null;

  const mode = modes[day];
  const setMode = (m) => setModes(prev => ({ ...prev, [day]: m }));
  const parseDay = (d) => (modes[d] === 'tingkat' ? parseBulkLevelInputs(levelTexts[d]) : parseBulkWarningText(narasiTexts[d]));
  const results = { 1: parseDay(1), 2: parseDay(2), 3: parseDay(3) };
  const current = results[day];
  const filledDays = DAYS.filter(d => results[d]);

  const setLevel = (level, value) => {
    setLevelTexts(prev => ({ ...prev, [day]: { ...prev[day], [level]: value } }));
  };

  // Klik kode di panduan → ditambahkan ke kotak tingkat terakhir yang aktif.
  const insertCode = (code) => {
    if (mode !== 'tingkat') return;
    const cur = levelTexts[day][focusLevel] || '';
    const sep = cur.trim() ? (/[\s,]$/.test(cur) ? '' : ' ') : '';
    setLevel(focusLevel, cur + sep + code);
    inputRefs.current[focusLevel]?.focus();
  };

  const handleClearDay = () => {
    if (mode === 'tingkat') setLevelTexts(prev => ({ ...prev, [day]: emptyLevels() }));
    else setNarasiTexts(prev => ({ ...prev, [day]: '' }));
  };

  const handleConfirm = () => {
    const payload = {};
    filledDays.forEach(d => {
      const { waspada, siaga, awas, angin } = results[d];
      payload[d] = { waspada, siaga, awas, angin };
    });
    if (Object.keys(payload).length > 0) {
      onApply(payload);
      onClose();
    }
  };

  const dayTabs = DAYS.map(d => ({ id: d, label: `Hari ${d}`, dot: results[d] ? '#60A945' : undefined }));
  const modeTabs = [
    { id: 'tingkat', label: 'Per Tingkat', icon: 'fas fa-layer-group' },
    { id: 'narasi', label: 'Tempel Narasi', icon: 'fas fa-paste' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white w-full max-w-5xl max-h-[92vh] rounded-2xl shadow-2xl overflow-hidden border border-[#E6E7E8] flex flex-col">
        {/* Header */}
        <div className="bg-[#182168] px-5 py-4 flex justify-between items-center shrink-0">
          <div>
            <h2 className="text-white font-display font-semibold text-base flex items-center gap-2">
              <i className="fas fa-keyboard text-[#4D99D3]" aria-hidden="true" />
              Input Massal Peringatan Dini 3 Harian
            </h2>
            <p className="text-white/70 text-xs mt-0.5">
              Isi kab/kota per tingkat dengan kode singkat atau nama lengkap, lalu terapkan ke form.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-white/70 hover:text-white transition" aria-label="Tutup">
            <i className="fas fa-times text-xl" aria-hidden="true" />
          </button>
        </div>

        {/* Tab hari & mode */}
        <div className="flex flex-wrap items-center gap-3 justify-between px-5 py-3 border-b border-[#E6E7E8] shrink-0">
          <SegmentedTabs items={dayTabs} value={day} onChange={setDay} size="sm" />
          <SegmentedTabs items={modeTabs} value={mode} onChange={setMode} size="sm" />
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {(mode === 'tingkat' ? narasiTexts[day].trim() : LEVEL_IDS.some(l => levelTexts[day][l].trim())) && (
            <div className="rounded-xl border border-[#4D99D3]/30 bg-[#4D99D3]/10 p-3 text-xs font-semibold text-[#1A499A]">
              <i className="fas fa-info-circle mr-1.5" aria-hidden="true" />
              Hari {day} juga punya isian di mode {mode === 'tingkat' ? 'Tempel Narasi' : 'Per Tingkat'}. Isian itu tidak dipakai; yang diterapkan hanya mode yang sedang dipilih.
            </div>
          )}
          {current?.notes?.length > 0 && (
            <div className="rounded-xl border border-[#FAC016]/50 bg-[#FAC016]/10 p-3 space-y-1">
              {current.notes.map(n => (
                <p key={n} className="text-xs font-semibold text-[#7a5a00]">
                  <i className="fas fa-exclamation-circle mr-1.5" aria-hidden="true" />{n}
                </p>
              ))}
            </div>
          )}
          {mode === 'tingkat' ? (
            <div className={`grid gap-4 ${showGuide ? 'lg:grid-cols-[1fr_300px]' : ''}`}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 content-start">
                {LEVEL_IDS.map(level => {
                  const st = LEVEL_STYLE[level];
                  const kabs = current?.[level] || [];
                  return (
                    <div key={level} className={`${PANEL_CLASS} p-3 space-y-2 ${focusLevel === level ? 'ring-2 ring-[#1A499A]/20' : ''}`}>
                      <label htmlFor={`bulk-${level}`} className="flex items-center gap-2 font-display text-xs font-semibold text-slate-600">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: st.dot }} aria-hidden="true" />
                        <span className="text-[#182168]">{st.label}</span>
                        {st.sub && <span className="font-medium text-slate-500">{st.sub}</span>}
                        <span className="ml-auto text-slate-500">{kabs.length}</span>
                      </label>
                      <textarea
                        id={`bulk-${level}`}
                        ref={el => { inputRefs.current[level] = el; }}
                        rows={2}
                        className={fieldClass({ className: 'resize-y' })}
                        placeholder={level === 'waspada' ? 'Contoh: PT01 PF0 PS3 atau Kota Kupang, Ende' : 'Kode atau nama kab/kota'}
                        value={levelTexts[day][level]}
                        onFocus={() => setFocusLevel(level)}
                        onChange={e => setLevel(level, e.target.value)}
                      />
                      <KabChips kabs={kabs} />
                    </div>
                  );
                })}
              </div>

              {showGuide && (
                <div className={`${PANEL_CLASS} p-3 space-y-3 text-xs self-start`}>
                  <div className="flex items-center justify-between">
                    <span className="font-display font-semibold text-[#182168]">Panduan Kode</span>
                    <button type="button" onClick={() => setShowGuide(false)} className="text-slate-500 hover:text-[#182168]" aria-label="Sembunyikan panduan">
                      <i className="fas fa-times" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="text-slate-600">
                    Kode pulau + nomor, mis. <b className="font-mono">PT01</b> = Kab. Kupang &amp; Kota Kupang.
                    Kode tanpa nomor (<b className="font-mono">PS</b>) = satu pulau, <b className="font-mono">semua</b> = 22 kab/kota.
                    Klik kode untuk menambahkannya ke kotak <b>{LEVEL_STYLE[focusLevel].label}</b>.
                  </p>
                  {ISLAND_CODES.map(isl => (
                    <div key={isl.code}>
                      <button
                        type="button"
                        onClick={() => insertCode(isl.code)}
                        className="font-display font-semibold text-[#1A499A] hover:underline"
                        title={`Tambahkan seluruh ${isl.label}`}
                      >
                        <span className="font-mono">{isl.code}</span> · {isl.label}
                      </button>
                      <div className="mt-1 grid grid-cols-1 gap-0.5">
                        {isl.items.map(it => (
                          <button
                            key={it.code}
                            type="button"
                            onClick={() => insertCode(it.code)}
                            className="flex items-center gap-2 text-left px-1.5 py-0.5 rounded-lg hover:bg-white"
                          >
                            <span className="font-mono font-semibold text-[#182168] w-9">{it.code}</span>
                            <span className="text-slate-600">{it.kab}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="bulk-narasi" className="block font-display text-xs font-semibold text-slate-600">
                  Narasi Hari {day}
                </label>
                <textarea
                  id="bulk-narasi"
                  className={fieldClass({ className: 'h-72 resize-y' })}
                  placeholder={'Tempel narasi peringatan, mis.\nWASPADA Hujan Sedang-Lebat: Kota Kupang, Manggarai Barat.\nSIAGA: Kabupaten Kupang.\nAngin Kencang: Rote Ndao.'}
                  value={narasiTexts[day]}
                  onChange={e => setNarasiTexts(prev => ({ ...prev, [day]: e.target.value }))}
                />
                <p className="text-xs text-slate-500">
                  Tingkat dibaca dari kata kunci (Waspada/Siaga/Awas/Angin) sebelum nama wilayah. Wilayah tanpa kata kunci masuk Waspada.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 self-start">
                {LEVEL_IDS.map(level => (
                  <div key={level} className={`${PANEL_CLASS} p-3 space-y-2`}>
                    <div className="flex items-center gap-2 font-display text-xs font-semibold text-[#182168]">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: LEVEL_STYLE[level].dot }} aria-hidden="true" />
                      {LEVEL_STYLE[level].label}
                      <span className="ml-auto text-slate-500">{current?.[level]?.length || 0}</span>
                    </div>
                    <KabChips kabs={current?.[level]} />
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Bar aksi */}
        <div className="flex flex-wrap items-center gap-3 px-5 py-3 border-t border-[#E6E7E8] bg-[#F5F7FA] shrink-0">
          <p className="text-xs text-slate-600 flex-1 min-w-[200px]">
            {filledDays.length
              ? <>Akan menimpa isian <b>Hari {filledDays.join(', ')}</b> di form. Hari tanpa isian tidak berubah.</>
              : 'Belum ada isian.'}
          </p>
          {mode === 'tingkat' && !showGuide && (
            <Button variant="ghost" size="sm" icon="fas fa-book-open" onClick={() => setShowGuide(true)}>Panduan Kode</Button>
          )}
          <Button variant="secondary" size="sm" icon="fas fa-eraser" onClick={handleClearDay}>Kosongkan Hari {day}</Button>
          <Button variant="secondary" onClick={onClose}>Batal</Button>
          <Button variant="success" icon="fas fa-check-double" disabled={!filledDays.length} onClick={handleConfirm}>
            Terapkan ke Form
          </Button>
        </div>
      </div>
    </div>
  );
}
