import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';

export default function AdminSosmed() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('harian');
  const [loading, setLoading] = useState(false);
  const [configs, setConfigs] = useState({
    harian: { mandatory: '0', default: '0,1,2,3,4,5,6,7,8,9,10' },
    mingguan: { mandatory: '0', default: '0,1,2,3,4,5,6,7' }
  });

  const loadConfigs = async () => {
    setLoading(true);
    try {
      const harian = await api.getSosmedConfig('harian');
      const mingguan = await api.getSosmedConfig('mingguan');
      
      setConfigs({
        harian: { 
          mandatory: (harian.mandatory_indices || []).join(','),
          default: (harian.default_indices || []).join(',')
        },
        mingguan: { 
          mandatory: (mingguan.mandatory_indices || []).join(','),
          default: (mingguan.default_indices || []).join(',')
        }
      });
    } catch (err) {
      showToast('Gagal memuat konfigurasi: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfigs();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const current = configs[activeTab];
      const payload = {
        mandatory_indices: current.mandatory.split(',').map(v => v.trim()).filter(v => v !== '').map(Number),
        default_indices: current.default.split(',').map(v => v.trim()).filter(v => v !== '').map(Number)
      };

      await api.updateSosmedConfig(activeTab, payload);
      showToast(`Konfigurasi ${activeTab.toUpperCase()} berhasil disimpan!`, 'success');
      loadConfigs();
    } catch (err) {
      showToast('Gagal menyimpan: ' + err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const updateField = (tab, field, value) => {
    setConfigs(prev => ({
      ...prev,
      [tab]: { ...prev[tab], [field]: value }
    }));
  };

  return (
    <div className="animate-fade-in-up">
      <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-xl overflow-hidden max-w-4xl mx-auto border-t-8 border-indigo-600">
        <div className="p-10">
          <div className="flex items-center gap-5 mb-10">
            <div className="w-16 h-16 rounded-[2rem] bg-indigo-600 text-white flex items-center justify-center text-2xl shadow-2xl shadow-indigo-200">
              <i className="fas fa-sliders-h" />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-800 uppercase tracking-widest leading-none">Sosmed Preview Control</h1>
              <p className="text-xs text-slate-400 font-bold uppercase tracking-tighter mt-1.5 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Konfigurasi Indeks Gambar untuk Checklist Reviewer
              </p>
            </div>
          </div>

          {/* TAB SELECTOR */}
          <div className="flex gap-2 p-1.5 bg-slate-100 rounded-2xl w-fit mb-10 border border-slate-200">
             <button 
                onClick={() => setActiveTab('harian')}
                className={`px-8 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'harian' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:bg-white/50'}`}
             >
                Peringatan Harian
             </button>
             <button 
                onClick={() => setActiveTab('mingguan')}
                className={`px-8 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'mingguan' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:bg-white/50'}`}
             >
                Prospek Mingguan
             </button>
          </div>

          <form onSubmit={handleSave} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
               <div className="space-y-6">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-3 ml-1 flex items-center justify-between">
                      Wajib Dipilih (Mandatory)
                      <span className="bg-red-50 text-red-600 px-2 py-0.5 rounded text-[10px] font-extrabold border border-red-100 uppercase tracking-normal">Must Include</span>
                    </label>
                    <input 
                      type="text"
                      placeholder="Contoh: 0, 10"
                      value={configs[activeTab].mandatory}
                      onChange={e => updateField(activeTab, 'mandatory', e.target.value)}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all font-mono"
                    />
                    <p className="text-[10px] text-slate-400 mt-2 ml-1 leading-relaxed italic">
                      Indeks slide yang <b>tidak bisa di-deselect</b> oleh forecaster (biasanya Cover & Footer). Pisahkan dengan koma.
                    </p>
                  </div>
               </div>

               <div className="space-y-6">
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-3 ml-1 flex items-center justify-between">
                      Terpilih Secara Default
                      <span className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded text-[10px] font-extrabold border border-blue-100 uppercase tracking-normal">Auto-Selected</span>
                    </label>
                    <input 
                      type="text"
                      placeholder="Contoh: 0, 1, 2, 3"
                      value={configs[activeTab].default}
                      onChange={e => updateField(activeTab, 'default', e.target.value)}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all font-mono"
                    />
                    <p className="text-[10px] text-slate-400 mt-2 ml-1 leading-relaxed italic">
                      Indeks slide yang otomatis dicentang saat preview terbuka pertama kali.
                    </p>
                  </div>
               </div>
            </div>

            <div className="bg-indigo-50 border border-indigo-100 rounded-[2rem] p-8 flex items-start gap-4 shadow-sm">
               <div className="w-10 h-10 rounded-xl bg-white text-indigo-600 flex items-center justify-center shadow-sm shrink-0">
                  <i className="fas fa-lightbulb" />
               </div>
               <div>
                  <h4 className="text-[10px] font-black text-indigo-900 uppercase tracking-widest mb-1">Catatan Penting</h4>
                  <p className="text-[10px] text-indigo-700/70 font-bold leading-relaxed">
                    Indeks dimulai dari <b>0</b>. Contoh: Slide pertama adalah 0, slide kedua adalah 1, dst. 
                    Jika anda mengubah skrip n8n yang menghasilkan jumlah gambar berbeda, pastikan untuk menyesuaikan indeks di sini agar validasi user tetap akurat.
                  </p>
               </div>
            </div>

            <div className="pt-6">
               <button 
                  type="submit"
                  disabled={loading}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black uppercase tracking-widest text-xs py-5 rounded-[1.5rem] shadow-2xl shadow-indigo-600/30 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3"
               >
                  {loading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-save" />}
                  {loading ? 'Menyimpan...' : 'Simpan Konfigurasi'}
               </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
