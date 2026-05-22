import React, { useState, useEffect } from 'react';
import { Save, MonitorPlay, PaintBucket, ToggleLeft, ToggleRight, LayoutDashboard, Clock, Activity, CloudSun, Image } from 'lucide-react';
import api from '@/api/client';

export default function AdminDisplay() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState({
    theme: 'glass-dark',
    background_url: '',
    layout_mode: 'split-screen',
    widgets: []
  });
  const [toast, setToast] = useState(null);

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const res = await api.getDisplaySettings();
      if (res.status === 'success') {
        setConfig(res.data);
      }
    } catch (err) {
      showToast('Gagal memuat konfigurasi display: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await api.saveDisplaySettings(config);
      showToast('Konfigurasi berhasil disimpan & aktif!', 'success');
    } catch (err) {
      showToast('Gagal menyimpan: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const toggleWidget = (widgetId) => {
    setConfig(prev => ({
      ...prev,
      widgets: prev.widgets.map(w => w.id === widgetId ? { ...w, active: !w.active } : w)
    }));
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Memuat konfigurasi...</div>;
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      {toast && (
        <div className={`fixed top-4 right-4 px-6 py-3 rounded shadow-lg text-white ${toast.type === 'error' ? 'bg-red-500' : 'bg-emerald-500'} z-50 transition-all font-medium`}>
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="flex justify-between items-end border-b border-slate-200 pb-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-800 flex items-center gap-3">
            <MonitorPlay className="text-blue-600" size={32} />
            Display Manager
          </h1>
          <p className="text-slate-500 mt-2">Atur tata letak, tema, dan widget untuk layar Digital Signage TV Publik.</p>
        </div>
        <button 
          onClick={handleSave} 
          disabled={saving}
          className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-semibold flex items-center gap-2 shadow-sm transition-all focus:ring-4 focus:ring-blue-100 disabled:opacity-50"
        >
          {saving ? <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div> : <Save size={20} />}
          {saving ? 'Menyimpan...' : 'Save & Publish'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        
        {/* === KIRI: PENGATURAN TEMA & BACKGROUND === */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
              <PaintBucket className="text-indigo-500" size={20} />
              Theme & Appearance
            </h2>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Color Theme</label>
                <select 
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  value={config.theme}
                  onChange={(e) => setConfig({...config, theme: e.target.value})}
                >
                  <option value="glass-dark">Dark Mode (Glassmorphism)</option>
                  <option value="glass-light">Light Mode (Translucent)</option>
                  <option value="solid-blue">BMKG Blue Solid</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Background Image URL</label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <Image className="text-slate-400" size={16} />
                    </div>
                    <input 
                      type="text" 
                      placeholder="e.g. /uploads/bg/awan.mp4 or https://..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-4 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      value={config.background_url}
                      onChange={(e) => setConfig({...config, background_url: e.target.value})}
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-400 mt-1">Kosongkan jika menggunakan gradient bawaan Tailwind.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Layout Mode</label>
                <select 
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  value={config.layout_mode}
                  onChange={(e) => setConfig({...config, layout_mode: e.target.value})}
                >
                  <option value="split-screen">Split Screen (Carousel & Info)</option>
                  <option value="full-carousel">Full Carousel Only</option>
                  <option value="grid">Dashboard Grid</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* === KANAN: WIDGET BUILDER === */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
              <LayoutDashboard className="text-emerald-500" size={20} />
              Active Widgets
            </h2>
            <p className="text-sm text-slate-500 mb-4">Aktifkan atau matikan modul yang ingin ditampilkan di layar Signage.</p>

            <div className="space-y-3">
              {config.widgets.map((widget, idx) => (
                <div key={idx} className={`p-4 rounded-xl border flex items-center justify-between transition-all ${widget.active ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}>
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${widget.active ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-200 text-slate-400'}`}>
                      {widget.type === 'clock' ? <Clock size={20} /> : widget.type === 'ticker_dinamika' ? <Activity size={20} /> : <CloudSun size={20} />}
                    </div>
                    <div>
                      <h3 className={`font-semibold ${widget.active ? 'text-emerald-800' : 'text-slate-500'}`}>
                        {widget.type === 'clock' ? 'Digital Live Clock' : 
                         widget.type === 'ticker_dinamika' ? 'News Ticker (Marquee)' : 
                         'Carousel Cuaca (Harian/Bandara)'}
                      </h3>
                      <p className="text-xs text-slate-400">Position: {widget.position || 'bottom / marquee'}</p>
                    </div>
                  </div>
                  
                  <button onClick={() => toggleWidget(widget.id)} className={`transition-colors ${widget.active ? 'text-emerald-500' : 'text-slate-300'}`}>
                    {widget.active ? <ToggleRight size={36} /> : <ToggleLeft size={36} />}
                  </button>
                </div>
              ))}
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
