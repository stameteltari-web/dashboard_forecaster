import React from 'react';
import RichTextEditor from '../editor/RichTextEditor';
import WeatherPills from './WeatherPills';

/**
 * InputModeToggle — Toggle between "Input Teks" (free-text) and "Input Parameter" (structured fields).
 */
function InputModeToggle({ mode, onChange }) {
  return (
    <div className="flex bg-slate-200 p-0.5 rounded-lg gap-0.5">
      <button
        type="button"
        onClick={() => onChange('parameter')}
        className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider transition-all flex items-center gap-1 ${
          mode === 'parameter'
            ? 'bg-white text-blue-600 shadow-sm'
            : 'text-slate-400 hover:text-slate-600'
        }`}
      >
        <i className="fas fa-sliders-h" /> Parameter
      </button>
      <button
        type="button"
        onClick={() => onChange('text')}
        className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider transition-all flex items-center gap-1 ${
          mode === 'text'
            ? 'bg-white text-blue-600 shadow-sm'
            : 'text-slate-400 hover:text-slate-600'
        }`}
      >
        <i className="fas fa-align-left" /> Teks
      </button>
    </div>
  );
}

function RequiredBadge() {
  return (
    <span className="text-[8px] font-black py-0.5 px-1.5 bg-red-100 text-red-500 rounded uppercase tracking-tighter ml-1.5">
      Wajib
    </span>
  );
}

function OptionalBadge() {
  return (
    <span className="text-[8px] font-black py-0.5 px-1.5 bg-slate-100 text-slate-400 rounded uppercase tracking-tighter ml-1.5">
      Opsional
    </span>
  );
}

// Default text templates for D, E, F
const TEXT_TEMPLATES = {
  suhuLaut: `Suhu muka laut di wilayah NTT umumnya berkisar antara ...°C – ...°C dengan anomali suhu muka laut di wilayah NTT berkisar antara ...°C hingga ...°C.`,
  tekanan: `Tekanan udara di wilayah Indonesia pada umumnya berkisar antara ... – ... hPa. Tekanan udara di wilayah Asia berkisar antara ... – ... hPa, sedangkan di wilayah Australia berkisar antara ... hPa – ... hPa.`,
  general: `Kondisi cuaca secara umum ... dan ada potensi ... di seluruh wilayah NTT. Suhu udara berkisar dari ... – ...°C, kelembaban udara berkisar antara ... – ...%.`,
};

/**
 * Check if required fields in pantauan data are filled.
 * Returns array of missing field labels.
 */
export function getRequiredWarnings(data) {
  const strip = (h) => (h || '').replace(/<[^>]*>?/gm, '').trim();
  const warnings = [];

  // A. Musim
  if (!strip(data.musim)) warnings.push('A. Musim');

  // D. Suhu Muka Laut
  if (data.suhuLautMode === 'text') {
    if (!strip(data.suhuLautText)) warnings.push('D. Suhu Muka Laut');
  } else {
    const s = data.suhuLaut || {};
    if (!s.min && !s.max && !s.anomaliMin && !s.anomaliMax) warnings.push('D. Suhu Muka Laut');
  }

  // E. Tekanan Udara
  if (data.tekananMode === 'text') {
    if (!strip(data.tekananText)) warnings.push('E. Tekanan Udara');
  } else {
    const t = data.tekanan || {};
    if (!t.indoMin && !t.indoMax && !t.asiaMin && !t.asiaMax && !t.ausMin && !t.ausMax) warnings.push('E. Tekanan Udara');
  }

  // F. General Condition
  if (data.generalMode === 'text') {
    if (!strip(data.generalText)) warnings.push('F. General Condition');
  } else {
    const g = data.general || {};
    if ((!g.cuacaA || g.cuacaA === '-') && !g.suhuMin && !g.suhuMax) warnings.push('F. General Condition');
  }

  return warnings;
}

export default function PantauanSection({ data, onChange, disabled, onOpenTemplate }) {
  const updateField = (field, val) => {
    onChange({ ...data, [field]: val });
  };

  const updateNested = (field, sub, val) => {
    onChange({
      ...data,
      [field]: { ...data[field], [sub]: val }
    });
  };

  const handlePillRange = (field, subA, subB, clickedVal) => {
    const currentA = data[field][subA];
    const currentB = data[field][subB];
    let newA = currentA;
    let newB = currentB;

    if (clickedVal === currentA) {
      newA = currentB;
      newB = '-';
    } else if (clickedVal === currentB) {
      newB = '-';
    } else if (currentA === '-') {
      newA = clickedVal;
    } else if (currentB === '-') {
      newB = clickedVal;
    } else {
      newA = currentB;
      newB = clickedVal;
    }

    onChange({
      ...data,
      [field]: { ...data[field], [subA]: newA, [subB]: newB }
    });
  };

  // Input mode states for D, E, F (stored in data to persist across saves)
  const suhuLautMode = data.suhuLautMode || 'parameter';
  const tekananMode = data.tekananMode || 'parameter';
  const generalMode = data.generalMode || 'parameter';

  const setMode = (field, mode) => {
    onChange({ ...data, [`${field}Mode`]: mode });
  };

  // Compute required warnings
  const warnings = getRequiredWarnings(data);

  return (
    <div className="space-y-3">
      {/* Required fields warning banner */}
      {!disabled && warnings.length > 0 && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 animate-fade-in-up">
          <i className="fas fa-exclamation-triangle text-amber-500 mt-0.5 text-xs" />
          <div>
            <p className="text-[10px] font-bold text-amber-700">
              Field wajib belum terisi: <span className="text-amber-900">{warnings.join(', ')}</span>
            </p>
          </div>
        </div>
      )}

      {/* a. Musim — REQUIRED */}
      <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center">
            a. Musim <RequiredBadge />
          </label>
          <button 
            type="button"
            onClick={() => onOpenTemplate('Musim', 'musim')}
            className="text-[9px] bg-blue-600 text-white px-2 py-0.5 rounded font-bold hover:bg-blue-700 transition"
          >
            TEMPLATE
          </button>
        </div>
        <div className="bg-white p-2 rounded-lg border">
          <RichTextEditor
            value={data.musim}
            onChange={(v) => updateField('musim', v)}
            disabled={disabled}
            placeholder="Template: Saat ini wilayah NTT berada pada..."
          />
        </div>
      </div>

      {/* b. Regional Atmospheric Dynamic — OPTIONAL */}
      <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center">
            b. Regional Atmospheric Dynamic <OptionalBadge />
          </label>
          <button 
            type="button"
            onClick={() => onOpenTemplate('Regional Dynamic', 'regional')}
            className="text-[9px] bg-blue-600 text-white px-2 py-0.5 rounded font-bold hover:bg-blue-700 transition"
          >
            TEMPLATE
          </button>
        </div>
        <div className="bg-white p-2 rounded-lg border">
          <RichTextEditor
            value={data.regional}
            onChange={(v) => updateField('regional', v)}
            disabled={disabled}
            placeholder="Template: Kondisi dinamika atmosfer regional..."
          />
        </div>
      </div>

      {/* c. Kelembaban — OPTIONAL */}
      <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center">
            c. Kelembaban <OptionalBadge />
          </label>
          <button 
            type="button"
            onClick={() => onOpenTemplate('Kelembaban', 'kelembaban')}
            className="text-[9px] bg-blue-600 text-white px-2 py-0.5 rounded font-bold hover:bg-blue-700 transition"
          >
            TEMPLATE
          </button>
        </div>
        <div className="bg-white p-2 rounded-lg border">
          <RichTextEditor
            value={data.kelembaban}
            onChange={(v) => updateField('kelembaban', v)}
            disabled={disabled}
            placeholder="Template: Kelembaban udara pada lapisan..."
          />
        </div>
      </div>

      {/* d. Suhu Muka Laut — REQUIRED — with TEXT/PARAMETER toggle */}
      <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center">
            d. Suhu Muka Laut <RequiredBadge />
          </label>
          <div className="flex items-center gap-2">
            {suhuLautMode === 'parameter' && (
              <span className="text-[9px] font-black py-0.5 px-1.5 bg-amber-100 text-amber-700 rounded-lg uppercase tracking-tighter">
                *Titik (.) bukan koma
              </span>
            )}
            <InputModeToggle mode={suhuLautMode} onChange={(m) => setMode('suhuLaut', m)} />
          </div>
        </div>

        {suhuLautMode === 'parameter' ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <RangeInput label="Suhu Min" value={data.suhuLaut.min} onChange={(v) => updateNested('suhuLaut', 'min', v)} suffix="°C" />
            <RangeInput label="Suhu Max" value={data.suhuLaut.max} onChange={(v) => updateNested('suhuLaut', 'max', v)} suffix="°C" />
            <RangeInput label="Anomali Min" value={data.suhuLaut.anomaliMin} onChange={(v) => updateNested('suhuLaut', 'anomaliMin', v)} suffix="°C" />
            <RangeInput label="Anomali Max" value={data.suhuLaut.anomaliMax} onChange={(v) => updateNested('suhuLaut', 'anomaliMax', v)} suffix="°C" />
          </div>
        ) : (
          <div className="bg-white p-2 rounded-lg border">
            <RichTextEditor
              value={data.suhuLautText || ''}
              onChange={(v) => updateField('suhuLautText', v)}
              disabled={disabled}
              placeholder={TEXT_TEMPLATES.suhuLaut}
            />
          </div>
        )}
      </div>

      {/* e. Tekanan Udara — REQUIRED — with TEXT/PARAMETER toggle */}
      <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center">
            e. Tekanan Udara <RequiredBadge />
          </label>
          <InputModeToggle mode={tekananMode} onChange={(m) => setMode('tekanan', m)} />
        </div>

        {tekananMode === 'parameter' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <RangeInput label="Indo Min" value={data.tekanan.indoMin} onChange={(v) => updateNested('tekanan', 'indoMin', v)} suffix="hPa" />
              <RangeInput label="Indo Max" value={data.tekanan.indoMax} onChange={(v) => updateNested('tekanan', 'indoMax', v)} suffix="hPa" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <RangeInput label="Asia Min" value={data.tekanan.asiaMin} onChange={(v) => updateNested('tekanan', 'asiaMin', v)} suffix="hPa" />
              <RangeInput label="Asia Max" value={data.tekanan.asiaMax} onChange={(v) => updateNested('tekanan', 'asiaMax', v)} suffix="hPa" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <RangeInput label="Aus Min" value={data.tekanan.ausMin} onChange={(v) => updateNested('tekanan', 'ausMin', v)} suffix="hPa" />
              <RangeInput label="Aus Max" value={data.tekanan.ausMax} onChange={(v) => updateNested('tekanan', 'ausMax', v)} suffix="hPa" />
            </div>
          </div>
        ) : (
          <div className="bg-white p-2 rounded-lg border">
            <RichTextEditor
              value={data.tekananText || ''}
              onChange={(v) => updateField('tekananText', v)}
              disabled={disabled}
              placeholder={TEXT_TEMPLATES.tekanan}
            />
          </div>
        )}
      </div>

      {/* f. General Condition — REQUIRED — with TEXT/PARAMETER toggle */}
      <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center">
            f. General Condition <RequiredBadge />
          </label>
          <InputModeToggle mode={generalMode} onChange={(m) => setMode('general', m)} />
        </div>

        {generalMode === 'parameter' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              <div className="p-3 bg-white rounded-xl border border-slate-100 shadow-sm flex flex-col justify-between">
                 <div>
                   <label className="text-[9px] font-black text-slate-400 uppercase mb-1.5 block tracking-widest">Cuaca Secara Umum (Range)</label>
                   <WeatherPills 
                     selectedA={data.general.cuacaA} 
                     selectedB={data.general.cuacaB} 
                     onChange={(val) => handlePillRange('general', 'cuacaA', 'cuacaB', val)}
                     disabled={disabled}
                   />
                 </div>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-100 shadow-sm">
                 <div className="flex items-center justify-between mb-1.5">
                   <label className="text-[9px] font-black text-slate-400 uppercase flex items-center gap-1.5 tracking-widest">
                     <input 
                       type="checkbox" 
                       checked={data.general.potensiOn} 
                       onChange={(e) => updateNested('general', 'potensiOn', e.target.checked)}
                       className="w-3 h-3 rounded accent-emerald-500"
                     />
                     Potensi Hujan (Range)
                   </label>
                 </div>
                 {data.general.potensiOn ? (
                    <div className="flex flex-col gap-3">
                      <div className="flex-1">
                        <WeatherPills 
                          selectedA={data.general.potensiA} 
                          selectedB={data.general.potensiB} 
                          onChange={(val) => handlePillRange('general', 'potensiA', 'potensiB', val)}
                          isRain={true}
                          disabled={disabled}
                        />
                      </div>
                      <div className="flex gap-2">
                        <label className={`flex-1 flex items-center gap-1.5 px-2 py-1.5 rounded-lg border transition-all cursor-pointer ${data.general.petir ? 'bg-amber-50 border-amber-200 text-amber-700' : 'bg-slate-50 border-slate-100 text-slate-400 hover:bg-slate-100'}`}>
                          <input 
                            type="checkbox" 
                            checked={data.general.petir} 
                            onChange={(e) => updateNested('general', 'petir', e.target.checked)}
                            className="w-3 h-3 rounded accent-amber-500"
                          />
                          <span className="text-[9px] font-black uppercase whitespace-nowrap">Disertai Petir</span>
                        </label>
                        <label className={`flex-1 flex items-center gap-1.5 px-2 py-1.5 rounded-lg border transition-all cursor-pointer ${data.general.angin ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-slate-50 border-slate-100 text-slate-400 hover:bg-slate-100'}`}>
                          <input 
                            type="checkbox" 
                            checked={data.general.angin} 
                            onChange={(e) => updateNested('general', 'angin', e.target.checked)}
                            className="w-3 h-3 rounded accent-indigo-500"
                          />
                          <span className="text-[9px] font-black uppercase whitespace-nowrap">Angin Kencang</span>
                        </label>
                      </div>
                    </div>
                 ) : (
                    <div className="h-[60px] flex items-center justify-center text-[9px] font-bold text-slate-300 italic border-2 border-dashed border-slate-50 rounded-lg">
                      Potensi Hujan Dinonaktifkan
                    </div>
                 )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="flex-1">
                <label className="text-[9px] font-black text-slate-400 uppercase mb-1 block">Lokasi Potensi</label>
                <input 
                  type="text" 
                  value={data.general.lokasi} 
                  onChange={(e) => updateNested('general', 'lokasi', e.target.value)}
                  placeholder="Default: seluruh wilayah NTT"
                  className="w-full text-[11px] font-bold bg-white border border-slate-300 p-1.5 rounded-lg shadow-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 placeholder:text-slate-300 outline-none transition-all"
                />
                <span className="text-[8px] text-slate-400 mt-0.5 block">Jika kosong, default: "seluruh wilayah NTT"</span>
              </div>
              <div className="flex gap-3">
                 <RangeInput label="Suhu Min" value={data.general.suhuMin} onChange={(v) => updateNested('general', 'suhuMin', v)} suffix="°C" />
                 <RangeInput label="Suhu Max" value={data.general.suhuMax} onChange={(v) => updateNested('general', 'suhuMax', v)} suffix="°C" />
              </div>
               <div className="flex gap-3">
                 <RangeInput label="Lembap Min" value={data.general.lembapMin} onChange={(v) => updateNested('general', 'lembapMin', v)} suffix="%" />
                 <RangeInput label="Lembap Max" value={data.general.lembapMax} onChange={(v) => updateNested('general', 'lembapMax', v)} suffix="%" />
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white p-2 rounded-lg border">
            <RichTextEditor
              value={data.generalText || ''}
              onChange={(v) => updateField('generalText', v)}
              disabled={disabled}
              placeholder={TEXT_TEMPLATES.general}
            />
          </div>
        )}
      </div>

      {/* g. Significant Weather — OPTIONAL */}
      <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center">
            g. Significant Weather (Points) <OptionalBadge />
          </label>
          <button 
            type="button"
            onClick={() => onOpenTemplate('Significant Weather', 'sigWeather', (data.sigWeather || []).length)}
            className="text-[9px] bg-blue-600 text-white px-2 py-0.5 rounded font-bold hover:bg-blue-700 transition"
          >
            TEMPLATE
          </button>
        </div>
        <div className="space-y-1.5">
          {(data.sigWeather || []).map((pt, idx) => (
            <div key={idx} className="flex gap-2 items-start bg-white p-2 rounded-lg border shadow-sm group">
              <div className="w-1.5 h-1.5 bg-blue-500 rounded-full mt-2 ml-1 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start">
                  <RichTextEditor
                    value={pt}
                    onChange={(v) => {
                      const newList = [...data.sigWeather];
                      newList[idx] = v;
                      updateField('sigWeather', newList);
                    }}
                    disabled={disabled}
                  />
                  <button 
                    type="button"
                    onClick={() => onOpenTemplate('Significant Weather', 'sigWeather', idx)}
                    className="text-[9px] text-blue-500 font-bold opacity-0 group-hover:opacity-100 uppercase"
                  >
                    GANTI
                  </button>
                </div>
              </div>
              <button 
                onClick={() => updateField('sigWeather', data.sigWeather.filter((_, i) => i !== idx))}
                className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition"
              >
                <i className="fas fa-times-circle" />
              </button>
            </div>
          ))}
          <button 
            type="button"
            onClick={() => updateField('sigWeather', [...(data.sigWeather || []), ''])}
            className="text-[9px] text-blue-600 font-bold hover:underline"
          >
            + Tambah Point Significant Weather
          </button>
        </div>
      </div>
    </div>
  );
}

function RangeInput({ label, value, onChange, suffix }) {
  return (
    <div className="flex-1">
      <label className="text-[9px] font-black text-slate-400 uppercase mb-0.5 block whitespace-nowrap tracking-wider">{label}</label>
      <div className="relative group">
        <input 
          type="text" 
          value={value} 
          onChange={(e) => onChange(e.target.value)}
          className="w-full text-[11px] font-black bg-white border border-slate-300 p-1.5 pr-7 rounded-lg shadow-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-all outline-none"
        />
        <span className="absolute right-1.5 top-1.5 text-[9px] font-bold text-slate-300 group-focus-within:text-blue-400 transition-colors uppercase">{suffix}</span>
      </div>
    </div>
  );
}
