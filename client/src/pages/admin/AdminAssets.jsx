import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';

export default function AdminAssets() {
  const [formData, setFormData] = useState({
    angin_3000ft: '',
    angin_3000ft_h1: '',
    mjo: '',
    olr: '',
    sst_analysis: '',
    tekanan_udara: ''
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    loadAssets();
  }, []);

  const loadAssets = async () => {
    try {
      const data = await api.getAssets();
      setFormData({
        angin_3000ft: data.angin_3000ft || '',
        angin_3000ft_h1: data.angin_3000ft_h1 || '',
        mjo: data.mjo || '',
        olr: data.olr || '',
        sst_analysis: data.sst_analysis || '',
        tekanan_udara: data.tekanan_udara || ''
      });
    } catch (err) {
      showToast('Gagal memuat assets: ' + err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await api.saveAssets(formData);
      showToast('Assets berhasil disimpan', 'success');
    } catch (err) {
      showToast('Gagal menyimpan assets: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const assetFields = [
    { name: 'angin_3000ft', label: 'Angin 3000ft', icon: 'fa-wind', color: 'text-indigo-500' },
    { name: 'angin_3000ft_h1', label: 'Angin 3000ft (H+1)', icon: 'fa-paper-plane', color: 'text-blue-500' },
    { name: 'mjo', label: 'MJO', icon: 'fa-chart-line', color: 'text-emerald-500' },
    { name: 'olr', label: 'OLR', icon: 'fa-globe-asia', color: 'text-cyan-500' },
    { name: 'sst_analysis', label: 'SST Analysis', icon: 'fa-water', color: 'text-amber-500' },
    { name: 'tekanan_udara', label: 'Tekanan Udara', icon: 'fa-tachometer-alt', color: 'text-purple-500' }
  ];

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-blue-500">
          <i className="fas fa-circle-notch fa-spin text-4xl"></i>
          <span className="text-xs font-black tracking-widest uppercase text-slate-400">Memuat Assets...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl animate-fade-in-up">
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-r from-slate-50 to-white px-8 py-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-800 tracking-tight">Atmosfer Assets & Gambar</h2>
            <p className="text-xs text-slate-500 font-medium mt-1">Masukkan URL gambar untuk digunakan dalam modal analisis dinamika atmosfer.</p>
          </div>
          <div className="w-12 h-12 bg-indigo-50 rounded-xl flex items-center justify-center text-indigo-500 text-xl shadow-inner border border-indigo-100/50">
            <i className="fas fa-images"></i>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {assetFields.map((field) => (
              <div key={field.name} className="space-y-2">
                <label className="flex items-center gap-2 text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">
                  <i className={`fas ${field.icon} ${field.color}`}></i>
                  {field.label}
                </label>
                <div className="relative group">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                    <i className="fas fa-link text-xs"></i>
                  </span>
                  <input
                    type="url"
                    name={field.name}
                    value={formData[field.name]}
                    onChange={handleChange}
                    placeholder="https://..."
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none focus:bg-white"
                  />
                </div>
                {formData[field.name] && (
                  <div className="mt-2 h-32 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 relative group-hover:border-blue-300 transition-colors">
                    <img 
                      src={formData[field.name]} 
                      alt={field.label}
                      className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                      onError={(e) => { e.target.style.display='none'; e.target.nextSibling.style.display='flex'; }}
                    />
                    <div className="absolute inset-0 hidden items-center justify-center text-xs font-bold text-slate-400 bg-slate-50">
                      <i className="fas fa-broken-image text-lg mr-2"></i> URL Tidak Valid
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              disabled={isSaving}
              className="bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-xs px-8 py-4 rounded-xl shadow-lg transition-all active:scale-95 disabled:opacity-70 disabled:active:scale-100 flex items-center gap-2"
            >
              {isSaving ? (
                <><i className="fas fa-spinner fa-spin"></i> Menyimpan...</>
              ) : (
                <><i className="fas fa-save"></i> Simpan Konfigurasi</>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
