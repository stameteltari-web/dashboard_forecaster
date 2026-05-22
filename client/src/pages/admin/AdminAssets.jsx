import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';

/**
 * Token Replacement logic (Shared/duplicated for preview)
 */
const replaceTokens = (pattern) => {
  if (!pattern) return '';
  const d = new Date();
  const getInfo = (offset = 0) => {
    const target = new Date();
    target.setUTCDate(target.getUTCDate() + offset);
    const yyyy = String(target.getUTCFullYear());
    const mm = String(target.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(target.getUTCDate()).padStart(2, '0');
    return { yyyy, mm, dd, full: `${yyyy}${mm}${dd}` };
  };

  const today = getInfo(0);
  const tomorrow = getInfo(1);
  const yesterday = getInfo(-1);

  return pattern
    .replace(/{{today}}/g, today.full)
    .replace(/{{tomorrow}}/g, tomorrow.full)
    .replace(/{{yesterday}}/g, yesterday.full)
    .replace(/{{year}}/g, today.yyyy)
    .replace(/{{month}}/g, today.mm)
    .replace(/{{day}}/g, today.dd)
    .replace(/{{prevYear}}/g, yesterday.yyyy)
    .replace(/{{prevMonth}}/g, yesterday.mm);
};

const DEFAULT_ASSETS = [
  { label: 'Angin 3000ft', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/Angin3000ft/Streamline_{{today}}070000.jpg' },
  { label: 'Angin 3000ft (H+1)', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/Angin3000ft/Streamline_{{tomorrow}}070000.jpg' },
  { label: 'MJO Phase Diagram', urlPattern: 'https://www.bom.gov.au/clim_data/IDCKGEM000/rmm.phase.Last40days.gif' },
  { label: 'OLR Anomalies', urlPattern: 'https://ncics.org/pub/mjo/v2/map/olr.cfs.all.indonesia.1.png' },
  { label: 'SST Analysis', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/mfy/ecmwf/Analisis/sst_anal_sea_dy.png' },
  { label: 'Tekanan Udara (Isobar)', urlPattern: 'https://web-meteo.bmkg.go.id//media/data/bmkg/mfy/archive/isobar12utc/{{prevYear}}/{{prevMonth}}/{{yesterday}}-isobar12utc.png' }
];

export default function AdminAssets() {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    loadAssets();
  }, []);

  const loadAssets = async () => {
    try {
      const data = await api.getAssets();
      const loadedItems = (data.items || []).length > 0 ? data.items : DEFAULT_ASSETS;
      setItems(loadedItems);
    } catch (err) {
      showToast('Gagal memuat assets: ' + err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddItem = () => {
    setItems([...items, { label: 'Asset Baru', urlPattern: '' }]);
  };

  const handleRemoveItem = (index) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleUpdateItem = (index, field, value) => {
    const newItems = [...items];
    newItems[index][field] = value;
    setItems(newItems);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await api.saveAssets({ items });
      showToast('Konfigurasi assets berhasil disimpan', 'success');
    } catch (err) {
      showToast('Gagal menyimpan assets: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    if (window.confirm('Reset semua assets ke default BMKG?')) {
      setItems([...DEFAULT_ASSETS]);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-blue-500">
          <i className="fas fa-circle-notch fa-spin text-4xl"></i>
          <span className="text-xs font-black tracking-widest uppercase text-slate-400">Memuat Konfigurasi...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl animate-fade-in-up pb-20">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-r from-slate-50 to-white px-8 py-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-800 tracking-tight">Konfigurasi Atmosfer Carousel</h2>
            <p className="text-xs text-slate-500 font-medium mt-1">Kelola daftar gambar yang muncul di dashboard. Gunakan tag dinamis untuk update otomatis.</p>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={handleReset}
              className="px-4 py-2 text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-red-500 transition-colors"
            >
              Reset Default
            </button>
            <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-500 text-xl shadow-inner border border-indigo-100/50">
              <i className="fas fa-sliders"></i>
            </div>
          </div>
        </div>

        <div className="p-8">
          <div className="mb-6 flex gap-4 p-4 bg-blue-50/50 border border-blue-100 rounded-xl text-[11px] text-blue-700 font-medium leading-relaxed uppercase tracking-wider">
             <i className="fas fa-info-circle text-lg mt-0.5" />
             <div>
               Tag Dinamis (UTC): <code className="bg-blue-100 px-1.5 py-0.5 rounded text-blue-800">{"{{today}}"}</code> {"(YYYYMMDD)"}, 
               <code className="bg-blue-100 px-1.5 py-0.5 rounded text-blue-800 ml-1">{"{{tomorrow}}"}</code>, 
               <code className="bg-blue-100 px-1.5 py-0.5 rounded text-blue-800 ml-1">{"{{yesterday}}"}</code>
             </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-4">
              {items.map((item, idx) => (
                <div key={idx} className="group bg-slate-50/50 border border-slate-100 rounded-2xl p-5 hover:border-indigo-200 hover:bg-white transition-all shadow-sm">
                  <div className="flex flex-col lg:flex-row gap-6">
                    {/* Input Area */}
                    <div className="flex-1 space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest flex items-center gap-2">
                          <i className="fas fa-hashtag"></i> Asset #{idx + 1}
                        </span>
                        <button 
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="text-slate-300 hover:text-red-500 transition-colors"
                        >
                          <i className="fas fa-trash-alt text-sm"></i>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">Label Menu</label>
                          <input 
                            type="text" 
                            value={item.label}
                            onChange={(e) => handleUpdateItem(idx, 'label', e.target.value)}
                            className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                            placeholder="Contoh: Angin 3000ft"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 ml-1">URL Pattern (Support Tags)</label>
                          <input 
                            type="text" 
                            value={item.urlPattern}
                            onChange={(e) => handleUpdateItem(idx, 'urlPattern', e.target.value)}
                            className="w-full px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                            placeholder="https://.../Streamline_{{today}}.jpg"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Preview Area */}
                    <div className="lg:w-64 h-32 lg:h-auto bg-slate-100 rounded-xl border border-slate-200 overflow-hidden relative flex flex-col items-center justify-center text-slate-400">
                      {item.urlPattern ? (
                        <>
                          <img 
                            src={replaceTokens(item.urlPattern)} 
                            alt="Preview" 
                            className="w-full h-full object-contain"
                            onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }}
                          />
                          <div className="absolute inset-0 hidden flex-col items-center justify-center gap-1 bg-slate-50 text-[9px] font-bold uppercase tracking-widest text-slate-400 text-center px-4">
                            <i className="fas fa-unlink text-lg"></i>
                            Link Error / Pattern Salah
                          </div>
                          <div className="absolute bottom-0 inset-x-0 bg-black/50 py-1 text-[8px] font-mono text-white text-center opacity-0 group-hover:opacity-100 transition-opacity">
                            PREVIEW RESULT (UTC)
                          </div>
                        </>
                      ) : (
                        <div className="text-[10px] font-black uppercase tracking-widest italic opacity-50">No Data</div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button 
              type="button"
              onClick={handleAddItem}
              className="w-full py-4 border-2 border-dashed border-slate-200 rounded-2xl text-slate-400 hover:border-indigo-400 hover:text-indigo-500 hover:bg-indigo-50/30 transition-all flex items-center justify-center gap-2 group"
            >
              <i className="fas fa-plus-circle transition-transform group-hover:rotate-180"></i>
              <span className="text-xs font-black uppercase tracking-widest">Tambah Asset Baru</span>
            </button>

            <div className="pt-8 border-t border-slate-100 flex justify-end gap-3 sticky bottom-0 bg-white py-4 z-20">
              <button
                type="submit"
                disabled={isSaving}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase tracking-widest text-xs px-10 py-4 rounded-xl shadow-lg shadow-indigo-200 transition-all active:scale-95 disabled:opacity-70 disabled:active:scale-100 flex items-center gap-2"
              >
                {isSaving ? (
                  <><i className="fas fa-spinner fa-spin"></i> Menyimpan...</>
                ) : (
                  <><i className="fas fa-save"></i> Simpan Semua Perubahan</>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
