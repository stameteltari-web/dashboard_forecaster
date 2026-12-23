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
      <div className="bg-white rounded-2xl border border-[#E6E7E8] shadow-sm overflow-hidden">
        <div className="p-10">
          {/* TAB SELECTOR */}
          <div className="flex gap-2 p-1.5 bg-slate-100 rounded-2xl w-fit mb-10 border border-[#E6E7E8]">
             <button 
                onClick={() => setActiveTab('harian')}
                className={`px-8 py-3 rounded-xl text-xs font-semibold transition-all ${activeTab === 'harian' ? 'bg-white text-[#1A499A] shadow-sm' : 'text-slate-500 hover:bg-white/50'}`}
             >
                Peringatan Harian
             </button>
             <button 
                onClick={() => setActiveTab('mingguan')}
                className={`px-8 py-3 rounded-xl text-xs font-semibold transition-all ${activeTab === 'mingguan' ? 'bg-white text-[#1A499A] shadow-sm' : 'text-slate-500 hover:bg-white/50'}`}
             >
                Prospek Mingguan
             </button>
          </div>

          <form onSubmit={handleSave} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
               <div className="space-y-6">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-3 ml-1 flex items-center justify-between">
                      Wajib Dipilih (Mandatory)
                      <span className="bg-[#DD101A]/10 text-[#DD101A] px-2 py-0.5 rounded text-xs font-semibold border border-[#DD101A]/30 tracking-normal">Must Include</span>
                    </label>
                    <input 
                      type="text"
                      placeholder="Contoh: 0, 10"
                      value={configs[activeTab].mandatory}
                      onChange={e => updateField(activeTab, 'mandatory', e.target.value)}
                      className="w-full bg-[#F5F7FA] border-2 border-[#E6E7E8] rounded-2xl px-6 py-4 text-sm font-bold text-slate-700 focus:outline-none focus:border-[#1A499A] focus:ring-4 focus:ring-[#1A499A]/10 transition-all font-mono"
                    />
                    <p className="text-xs text-slate-500 mt-2 ml-1 leading-relaxed italic">
                      Indeks slide yang <b>tidak bisa di-deselect</b> oleh forecaster (biasanya Cover & Footer). Pisahkan dengan koma.
                    </p>
                  </div>
               </div>

               <div className="space-y-6">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-3 ml-1 flex items-center justify-between">
                      Terpilih Secara Default
                      <span className="bg-[#4D99D3]/15 text-[#1A499A] px-2 py-0.5 rounded text-xs font-semibold border border-[#1A499A]/30 tracking-normal">Auto-Selected</span>
                    </label>
                    <input 
                      type="text"
                      placeholder="Contoh: 0, 1, 2, 3"
                      value={configs[activeTab].default}
                      onChange={e => updateField(activeTab, 'default', e.target.value)}
                      className="w-full bg-[#F5F7FA] border-2 border-[#E6E7E8] rounded-2xl px-6 py-4 text-sm font-bold text-slate-700 focus:outline-none focus:border-[#1A499A] focus:ring-4 focus:ring-[#1A499A]/10 transition-all font-mono"
                    />
                    <p className="text-xs text-slate-500 mt-2 ml-1 leading-relaxed italic">
                      Indeks slide yang otomatis dicentang saat preview terbuka pertama kali.
                    </p>
                  </div>
               </div>
            </div>

            <div className="bg-[#4D99D3]/15 border border-[#1A499A]/30 rounded-2xl p-8 flex items-start gap-4 shadow-sm">
               <div className="w-10 h-10 rounded-xl bg-white text-[#1A499A] flex items-center justify-center shadow-sm shrink-0">
                  <i className="fas fa-lightbulb" />
               </div>
               <div>
                  <h4 className="text-xs font-semibold text-[#1A499A] mb-1">Catatan Penting</h4>
                  <p className="text-xs text-[#1A499A] font-bold leading-relaxed">
                    Indeks dimulai dari <b>0</b>. Contoh: Slide pertama adalah 0, slide kedua adalah 1, dst. 
                    Jika anda mengubah skrip n8n yang menghasilkan jumlah gambar berbeda, pastikan untuk menyesuaikan indeks di sini agar validasi user tetap akurat.
                  </p>
               </div>
            </div>

            <div className="pt-6">
               <button 
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#1A499A] hover:bg-[#182168] text-white font-semibold text-xs py-5 rounded-[1.5rem] shadow-2xl  transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center gap-3"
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
