import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';

export default function AdminForecasters() {
  const [forecasters, setForecasters] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState('table'); // 'table' or 'spreadsheet'
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ id: null, name: '', nip: '', ttd: '' });
  const [spreadsheetData, setSpreadsheetData] = useState('');
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getForecasters();
      setForecasters(data);
      // Sync spreadsheet data
      const ssText = data.map(f => `${f.name || ''}\t${f.nip || ''}\t${f.ttd || ''}`).join('\n');
      setSpreadsheetData(ssText);
    } catch (err) {
      showToast('Gagal memuat data forecaster', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleEdit = (forecaster) => {
    setFormData({ id: forecaster.id, name: forecaster.name, nip: forecaster.nip, ttd: forecaster.ttd });
    setIsEditing(true);
    setViewMode('table');
  };

  const handleDelete = async (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteForecaster(id);
      showToast('Forecaster berhasil dihapus', 'success');
      loadData();
    } catch (err) {
      showToast('Gagal menghapus forecaster', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        await api.updateForecaster(formData.id, { name: formData.name, nip: formData.nip, ttd: formData.ttd });
        showToast('Forecaster diperbarui!', 'success');
      } else {
        await api.createForecaster({ name: formData.name, nip: formData.nip, ttd: formData.ttd });
        showToast('Forecaster ditambahkan!', 'success');
      }
      setIsEditing(false);
      setFormData({ id: null, name: '', nip: '', ttd: '' });
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan forecaster', 'error');
    }
  };

  const handleSpreadsheetSave = async () => {
    try {
      const lines = spreadsheetData.split('\n').filter(line => line.trim() !== '');
      const parsed = lines.map(line => {
        const [name, nip, ttd] = line.split('\t');
        return { name: name?.trim(), nip: nip?.trim(), ttd: ttd?.trim() };
      }).filter(f => f.name); // Require name

      if (parsed.length === 0 && lines.length > 0) {
        showToast('Format tidak valid. Gunakan TAB sebagai pemisah.', 'warning');
        return;
      }

      setIsLoading(true);
      await api.batchForecasters(parsed);
      showToast('Data berhasil diperbarui secara batch!', 'success');
      setViewMode('table');
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan batch data', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Tab Switcher */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div className="flex gap-2">
          <button 
            onClick={() => setViewMode('table')}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${viewMode === 'table' ? 'bg-blue-600 text-white shadow-md' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
          >
            <i className="fas fa-list mr-2"></i> Daftar & Entry
          </button>
          <button 
            onClick={() => setViewMode('spreadsheet')}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${viewMode === 'spreadsheet' ? 'bg-blue-600 text-white shadow-md' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
          >
            <i className="fas fa-th mr-2"></i> Spreadsheet View
          </button>
        </div>
        
        {viewMode === 'spreadsheet' && (
          <button 
            onClick={handleSpreadsheetSave}
            disabled={isLoading}
            className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white rounded-xl text-xs font-black uppercase tracking-widest shadow-lg transition-all active:scale-95"
          >
            <i className="fas fa-save mr-2"></i> Simpan Semua
          </button>
        )}
      </div>

      {viewMode === 'table' ? (
        <div className="flex flex-col md:flex-row gap-6">
          {/* Form Modal/Card */}
          <div className="w-full md:w-1/3">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sticky top-24">
              <h2 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2 text-slate-700">
                <i className="fas fa-user-edit text-blue-500"></i>
                {isEditing ? 'Edit Forecaster' : 'Tambah Forecaster'}
              </h2>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Nama Lengkap</label>
                  <input 
                    required
                    type="text" 
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                    placeholder="Contoh: Budi Santoso"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">NIP (Opsional)</label>
                  <input 
                    type="text" 
                    value={formData.nip}
                    onChange={e => setFormData({ ...formData, nip: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                    placeholder="Contoh: 199001012015031001"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">URL TTD</label>
                  <input 
                    type="text" 
                    value={formData.ttd}
                    onChange={e => setFormData({ ...formData, ttd: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                    placeholder="Contoh: https://link-ke-ttd.png"
                  />
                </div>
                
                <div className="pt-2 flex gap-2">
                  <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[10px] py-3 rounded-xl shadow-md transition-all active:scale-95">
                    <i className="fas fa-save mr-1"></i> Simpan
                  </button>
                  {isEditing && (
                    <button 
                      type="button" 
                      onClick={() => { setIsEditing(false); setFormData({ id: null, name: '', nip: '', ttd: '' }); }}
                      className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black uppercase tracking-widest text-[10px] py-3 rounded-xl transition-all active:scale-95"
                    >
                      Batal
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>

          {/* Table View */}
          <div className="w-full md:w-2/3">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-slate-50 text-slate-500 uppercase font-black text-[9px] tracking-widest">
                  <tr>
                    <th className="py-4 px-6 border-b border-slate-100">Nama</th>
                    <th className="py-4 px-6 border-b border-slate-100">NIP</th>
                    <th className="py-4 px-6 border-b border-slate-100">URL TTD</th>
                    <th className="py-4 px-6 border-b border-slate-100 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <tr>
                      <td colSpan="4" className="py-8 text-center text-xs text-slate-400 italic">
                        <i className="fas fa-circle-notch fa-spin text-blue-500 text-xl mb-2" /><br/>
                        Memuat data...
                      </td>
                    </tr>
                  ) : forecasters.length === 0 ? (
                    <tr>
                      <td colSpan="4" className="py-8 text-center text-xs text-slate-400 italic">
                        Belum ada data forecaster.
                      </td>
                    </tr>
                  ) : forecasters.map(f => (
                    <tr key={f.id} className="hover:bg-blue-50/50 transition-colors">
                      <td className="py-4 px-6 font-bold text-slate-700 text-sm">
                        {f.name}
                      </td>
                      <td className="py-4 px-6 font-mono text-xs text-slate-500">
                        {f.nip || '-'}
                      </td>
                      <td className="py-4 px-6 text-xs text-slate-400 italic font-mono">
                        {f.ttd || '-'}
                      </td>
                      <td className="py-4 px-6 text-right space-x-2">
                        <button onClick={() => handleEdit(f)} className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white transition-all text-xs border border-amber-100 shadow-sm">
                          <i className="fas fa-edit"></i>
                        </button>
                        <button onClick={() => handleDelete(f.id)} className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all text-xs border border-red-100 shadow-sm">
                          <i className="fas fa-trash"></i>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-black text-slate-800">Batch Spreadsheet Editor</h3>
              <p className="text-xs text-slate-500">Copy-paste langsung dari Excel atau Google Sheets. Gunakan format TAB sebagai pemisah.</p>
            </div>
            <div className="flex gap-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-4 py-2 rounded-lg border border-slate-100">
              <span>Kolom: Name</span>
              <span className="text-slate-200">|</span>
              <span>NIP</span>
              <span className="text-slate-200">|</span>
              <span>TTD</span>
            </div>
          </div>
          
          <div className="relative group">
             {/* Virtual Headers */}
            <div className="flex border-x border-t border-slate-200 bg-slate-50 rounded-t-xl overflow-hidden divide-x divide-slate-200">
                <div className="flex-1 py-1.5 px-4 text-[9px] font-black uppercase text-slate-400 tracking-tighter">Name</div>
                <div className="flex-1 py-1.5 px-4 text-[9px] font-black uppercase text-slate-400 tracking-tighter">NIP</div>
                <div className="flex-1 py-1.5 px-4 text-[9px] font-black uppercase text-slate-400 tracking-tighter">URL TTD</div>
            </div>
            <textarea 
              value={spreadsheetData}
              onChange={e => setSpreadsheetData(e.target.value)}
              placeholder="Paste data here...&#10;Budi Santoso&#09;19900101...&#09;https://link-ke-ttd.png"
              className="w-full h-96 bg-slate-50/30 border border-slate-200 rounded-b-xl p-6 font-mono text-sm focus:ring-4 focus:ring-blue-500/10 focus:border-blue-400 transition-all focus:outline-none resize-none leading-relaxed"
              spellCheck={false}
            />
            <div className="absolute right-4 bottom-4 opacity-0 group-hover:opacity-100 transition-opacity">
               <span className="text-[10px] bg-slate-800 text-white px-3 py-1.5 rounded-full font-bold">TAB SEPARATED</span>
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-100 p-4 rounded-xl flex gap-3">
             <i className="fas fa-exclamation-triangle text-amber-500 mt-0.5"></i>
             <div className="text-xs text-amber-800 leading-relaxed">
               <strong>Peringatan:</strong> Menyimpan mode spreadsheet akan <strong>mengganti seluruh daftar forecaster</strong> yang ada dengan data di atas. Pastikan data sudah benar sebelum menekan tombol simpan.
             </div>
          </div>
        </div>
      )}

      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title="Hapus Forecaster"
        message="Yakin ingin menghapus forecaster ini dari sistem? Tindakan ini tidak bisa dibatalkan."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}

