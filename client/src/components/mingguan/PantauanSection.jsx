import React from 'react';
import RichTextEditor from '../editor/RichTextEditor';
import WeatherPills from './WeatherPills';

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

  return (
    <div className="space-y-6">
      {/* a. Musim */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">a. Musim</label>
          <button 
            type="button"
            onClick={() => onOpenTemplate('Musim', 'musim')}
            className="text-[9px] bg-blue-600 text-white px-2 py-0.5 rounded font-bold hover:bg-blue-700 transition"
          >
            CARI TEMPLATE
          </button>
        </div>
        <div className="bg-white p-3 rounded-lg border">
          <RichTextEditor
            value={data.musim}
            onChange={(v) => updateField('musim', v)}
            disabled={disabled}
            placeholder="Template: Saat ini wilayah NTT berada pada..."
          />
        </div>
      </div>

      {/* b. Regional Atmospheric Dynamic */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">b. Regional Atmospheric Dynamic</label>
          <button 
            type="button"
            onClick={() => onOpenTemplate('Regional Dynamic', 'regional')}
            className="text-[9px] bg-blue-600 text-white px-2 py-0.5 rounded font-bold hover:bg-blue-700 transition"
          >
            CARI TEMPLATE
          </button>
        </div>
        <div className="bg-white p-3 rounded-lg border">
          <RichTextEditor
            value={data.regional}
            onChange={(v) => updateField('regional', v)}
            disabled={disabled}
            placeholder="Template: Kondisi dinamika atmosfer regional..."
          />
        </div>
      </div>

      {/* c. Kelembaban */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">c. Kelembaban</label>
          <button 
            type="button"
            onClick={() => onOpenTemplate('Kelembaban', 'kelembaban')}
            className="text-[9px] bg-blue-600 text-white px-2 py-0.5 rounded font-bold hover:bg-blue-700 transition"
          >
            CARI TEMPLATE
          </button>
        </div>
        <div className="bg-white p-3 rounded-lg border">
          <RichTextEditor
            value={data.kelembaban}
            onChange={(v) => updateField('kelembaban', v)}
            disabled={disabled}
            placeholder="Template: Kelembaban udara pada lapisan..."
          />
        </div>
      </div>

      {/* d. Suhu Muka Laut */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">d. Suhu Muka Laut</label>
          <span className="text-[8px] font-black py-0.5 px-2 bg-amber-100 text-amber-700 rounded-lg uppercase tracking-tighter">
            *Gunakan Titik (.) bukan koma (,) untuk angka desimal
          </span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <RangeInput label="Suhu Min" value={data.suhuLaut.min} onChange={(v) => updateNested('suhuLaut', 'min', v)} suffix="°C" />
          <RangeInput label="Suhu Max" value={data.suhuLaut.max} onChange={(v) => updateNested('suhuLaut', 'max', v)} suffix="°C" />
          <RangeInput label="Anomali Min" value={data.suhuLaut.anomaliMin} onChange={(v) => updateNested('suhuLaut', 'anomaliMin', v)} suffix="°C" />
          <RangeInput label="Anomali Max" value={data.suhuLaut.anomaliMax} onChange={(v) => updateNested('suhuLaut', 'anomaliMax', v)} suffix="°C" />
        </div>
      </div>

      {/* e. Tekanan Udara */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3 block">e. Tekanan Udara</label>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <RangeInput label="Indo Min" value={data.tekanan.indoMin} onChange={(v) => updateNested('tekanan', 'indoMin', v)} suffix="hPa" />
            <RangeInput label="Indo Max" value={data.tekanan.indoMax} onChange={(v) => updateNested('tekanan', 'indoMax', v)} suffix="hPa" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <RangeInput label="Asia Min" value={data.tekanan.asiaMin} onChange={(v) => updateNested('tekanan', 'asiaMin', v)} suffix="hPa" />
            <RangeInput label="Asia Max" value={data.tekanan.asiaMax} onChange={(v) => updateNested('tekanan', 'asiaMax', v)} suffix="hPa" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <RangeInput label="Aus Min" value={data.tekanan.ausMin} onChange={(v) => updateNested('tekanan', 'ausMin', v)} suffix="hPa" />
            <RangeInput label="Aus Max" value={data.tekanan.ausMax} onChange={(v) => updateNested('tekanan', 'ausMax', v)} suffix="hPa" />
          </div>
        </div>
      </div>

      {/* f. General Condition */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4 block">f. General Condition</label>
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="p-4 bg-white rounded-xl border border-slate-100 shadow-sm flex flex-col justify-between">
               <div>
                 <label className="text-[9px] font-black text-slate-400 uppercase mb-2 block tracking-widest">Cuaca Secara Umum (Range)</label>
                 <WeatherPills 
                   selectedA={data.general.cuacaA} 
                   selectedB={data.general.cuacaB} 
                   onChange={(val) => handlePillRange('general', 'cuacaA', 'cuacaB', val)}
                   disabled={disabled}
                 />
               </div>
            </div>

            <div className="p-4 bg-white rounded-xl border border-slate-100 shadow-sm">
               <div className="flex items-center justify-between mb-2">
                 <label className="text-[9px] font-black text-slate-400 uppercase flex items-center gap-2 tracking-widest">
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
                  <div className="flex flex-col gap-4">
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
                      <label className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border transition-all cursor-pointer ${data.general.petir ? 'bg-amber-50 border-amber-200 text-amber-700' : 'bg-slate-50 border-slate-100 text-slate-400 hover:bg-slate-100'}`}>
                        <input 
                          type="checkbox" 
                          checked={data.general.petir} 
                          onChange={(e) => updateNested('general', 'petir', e.target.checked)}
                          className="w-3 h-3 rounded accent-amber-500"
                        />
                        <span className="text-[8px] font-black uppercase whitespace-nowrap">Disertai Petir</span>
                      </label>
                      <label className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border transition-all cursor-pointer ${data.general.angin ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-slate-50 border-slate-100 text-slate-400 hover:bg-slate-100'}`}>
                        <input 
                          type="checkbox" 
                          checked={data.general.angin} 
                          onChange={(e) => updateNested('general', 'angin', e.target.checked)}
                          className="w-3 h-3 rounded accent-indigo-500"
                        />
                        <span className="text-[8px] font-black uppercase whitespace-nowrap">Angin Kencang</span>
                      </label>
                    </div>
                  </div>
               ) : (
                  <div className="h-[80px] flex items-center justify-center text-[10px] font-bold text-slate-300 italic border-2 border-dashed border-slate-50 rounded-xl">
                    Potensi Hujan Dinonaktifkan
                  </div>
               )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex-1">
              <label className="text-[9px] font-black text-slate-400 uppercase mb-1 block">Lokasi Potensi</label>
              <input 
                type="text" 
                value={data.general.lokasi} 
                onChange={(e) => updateNested('general', 'lokasi', e.target.value)}
                placeholder="Misal: di seluruh wilayah NTT"
                className="w-full text-xs font-bold bg-white border border-slate-300 p-2 rounded-xl shadow-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 placeholder:text-slate-300 outline-none transition-all"
              />
            </div>
            <div className="flex gap-4">
               <RangeInput label="Suhu Min" value={data.general.suhuMin} onChange={(v) => updateNested('general', 'suhuMin', v)} suffix="°C" />
               <RangeInput label="Suhu Max" value={data.general.suhuMax} onChange={(v) => updateNested('general', 'suhuMax', v)} suffix="°C" />
            </div>
             <div className="flex gap-4">
               <RangeInput label="Lembap Min" value={data.general.lembapMin} onChange={(v) => updateNested('general', 'lembapMin', v)} suffix="%" />
               <RangeInput label="Lembap Max" value={data.general.lembapMax} onChange={(v) => updateNested('general', 'lembapMax', v)} suffix="%" />
            </div>
          </div>
        </div>
      </div>

      {/* g. Significant Weather */}
      <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
        <div className="flex items-center justify-between mb-2">
          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">g. Significant Weather (Points)</label>
          <button 
            type="button"
            onClick={() => onOpenTemplate('Significant Weather', 'sigWeather', (data.sigWeather || []).length)}
            className="text-[9px] bg-blue-600 text-white px-2 py-0.5 rounded font-bold hover:bg-blue-700 transition"
          >
            CARI TEMPLATE
          </button>
        </div>
        <div className="space-y-2">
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
                    className="text-[8px] text-blue-500 font-bold opacity-0 group-hover:opacity-100 uppercase"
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
            className="text-[10px] text-blue-600 font-bold hover:underline"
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
      <label className="text-[9px] font-black text-slate-400 uppercase mb-1 block whitespace-nowrap tracking-wider">{label}</label>
      <div className="relative group">
        <input 
          type="text" 
          value={value} 
          onChange={(e) => onChange(e.target.value)}
          className="w-full text-xs font-black bg-white border border-slate-300 p-2 pr-8 rounded-xl shadow-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10 transition-all outline-none"
        />
        <span className="absolute right-2 top-2 text-[10px] font-bold text-slate-300 group-focus-within:text-blue-400 transition-colors uppercase">{suffix}</span>
      </div>
    </div>
  );
}
