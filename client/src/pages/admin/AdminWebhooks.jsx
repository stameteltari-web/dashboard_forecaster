import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';

export default function AdminWebhooks() {
  const [webhooks, setWebhooks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ id: null, name: '', url: '', status: 'active' });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getWebhooks();
      setWebhooks(data);
    } catch (err) {
      showToast('Gagal memuat data webhooks', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleEdit = (webhook) => {
    setFormData({ id: webhook.id, name: webhook.name, url: webhook.url, status: webhook.status });
    setIsEditing(true);
  };

  const handleDelete = async (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteWebhook(id);
      showToast('Webhook berhasil dihapus', 'success');
      loadData();
    } catch (err) {
      showToast('Gagal menghapus webhook', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        await api.updateWebhook(formData.id, { name: formData.name, url: formData.url, status: formData.status });
        showToast('Webhook diperbarui!', 'success');
      } else {
        await api.createWebhook({ name: formData.name, url: formData.url, status: formData.status });
        showToast('Webhook ditambahkan!', 'success');
      }
      setIsEditing(false);
      setFormData({ id: null, name: '', url: '', status: 'active' });
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan webhook', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row gap-6">
        {/* Form Modal/Card */}
        <div className="w-full md:w-1/3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sticky top-24">
            <h2 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2 text-slate-700">
              <i className="fas fa-link text-blue-500"></i>
              {isEditing ? 'Edit Webhook' : 'Tambah Webhook Baru'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Nama Webhook</label>
                <input 
                   required
                   type="text" 
                   value={formData.name}
                   onChange={e => setFormData({ ...formData, name: e.target.value })}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                   placeholder="Contoh: Group WhatsApp Staklim"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">URL Endpoint</label>
                <input 
                   required
                   type="url" 
                   value={formData.url}
                   onChange={e => setFormData({ ...formData, url: e.target.value })}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                   placeholder="https://..."
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Status</label>
                <select 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                  value={formData.status}
                  onChange={(e) => setFormData({...formData, status: e.target.value})}
                >
                  <option value="active">Aktif</option>
                  <option value="inactive">Non-Aktif</option>
                </select>
              </div>
              
              <div className="pt-2 flex gap-2">
                <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[10px] py-3 rounded-xl shadow-md transition-all active:scale-95">
                  <i className="fas fa-save mr-1"></i> Simpan
                </button>
                {isEditing && (
                  <button 
                    type="button" 
                    onClick={() => { setIsEditing(false); setFormData({ id: null, name: '', url: '', status: 'active' }); }}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black uppercase tracking-widest text-[10px] py-3 rounded-xl transition-all active:scale-95"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        {/* Table View Component */}
        <div className="w-full md:w-2/3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-500 uppercase font-black text-[10px] tracking-widest">
                <tr>
                  <th className="py-4 px-6 border-b border-slate-100 w-1/3">Detail Webhook</th>
                  <th className="py-4 px-6 border-b border-slate-100 w-1/2">URL</th>
                  <th className="py-4 px-6 border-b border-slate-100 text-right w-1/6">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr>
                    <td colSpan="3" className="py-8 text-center text-xs text-slate-400 italic">
                       <i className="fas fa-circle-notch fa-spin text-blue-500 text-xl mb-2" /><br/>
                       Memuat data...
                    </td>
                  </tr>
                ) : webhooks.length === 0 ? (
                  <tr>
                    <td colSpan="3" className="py-8 text-center text-xs text-slate-400 italic">
                      Belum ada data webhook dikonfigurasi.
                    </td>
                  </tr>
                ) : webhooks.map(wh => (
                  <tr key={wh.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-4 px-6">
                       <div className="font-bold text-slate-700 text-sm whitespace-normal">{wh.name}</div>
                       <div className="mt-1">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black tracking-widest uppercase ${wh.status === 'active' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                            {wh.status}
                          </span>
                       </div>
                    </td>
                    <td className="py-4 px-6">
                       <div className="max-w-[200px] sm:max-w-xs overflow-hidden text-ellipsis bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 font-mono text-[10px] text-slate-600 cursor-pointer hover:bg-slate-200" title={wh.url}>
                         {wh.url}
                       </div>
                    </td>
                    <td className="py-4 px-6 text-right space-x-2">
                       <button onClick={() => handleEdit(wh)} className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white transition-all text-xs border border-amber-100 shadow-sm">
                         <i className="fas fa-edit"></i>
                       </button>
                       <button onClick={() => handleDelete(wh.id)} className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all text-xs border border-red-100 shadow-sm">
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

      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title="Hapus Webhook"
        message="Yakin ingin menghapus webhook ini? Integrasi otomatis ke URL ini akan terhenti."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
