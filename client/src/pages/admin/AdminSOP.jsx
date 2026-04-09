import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';

export default function AdminSOP() {
  const [sops, setSops] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ id: null, shift: 'Pagi', task: '' });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getAllSOPs();
      setSops(data);
    } catch (err) {
      showToast('Gagal memuat data SOP', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleEdit = (sop) => {
    setFormData({ id: sop.id, shift: sop.shift, task: sop.task });
    setIsEditing(true);
  };

  const handleDelete = async (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteSOP(id);
      showToast('Tugas berhasil dihapus', 'success');
      loadData();
    } catch (err) {
      showToast('Gagal menghapus tugas', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        await api.updateSOP(formData.id, { shift: formData.shift, task: formData.task });
        showToast('SOP diperbarui!', 'success');
      } else {
        await api.createSOP({ shift: formData.shift, task: formData.task });
        showToast('SOP ditambahkan!', 'success');
      }
      setIsEditing(false);
      setFormData({ id: null, shift: 'Pagi', task: '' });
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan SOP', 'error');
    }
  };

  // Group by shifts
  const groupedSops = {
    'Pagi': sops.filter(s => s.shift === 'Pagi'),
    'Siang': sops.filter(s => s.shift === 'Siang'),
    'Malam': sops.filter(s => s.shift === 'Malam'),
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row gap-6">
        {/* Form Modal/Card */}
        <div className="w-full md:w-1/3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sticky top-24">
            <h2 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2 text-slate-700">
              <i className="fas fa-tasks text-blue-500"></i>
              {isEditing ? 'Edit Tugas SOP' : 'Tambah Tugas SOP'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Shift Jaga</label>
                <select 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                  value={formData.shift}
                  onChange={(e) => setFormData({...formData, shift: e.target.value})}
                >
                  <option value="Pagi">Shift Pagi</option>
                  <option value="Siang">Shift Siang</option>
                  <option value="Malam">Shift Malam</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Deskripsi Tugas</label>
                <textarea 
                   required
                   rows="4"
                   value={formData.task}
                   onChange={e => setFormData({ ...formData, task: e.target.value })}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none resize-none"
                   placeholder="Contoh: Mengirim Prospek Cuaca ke Provinsi..."
                ></textarea>
              </div>
              
              <div className="pt-2 flex gap-2">
                <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[10px] py-3 rounded-xl shadow-md transition-all active:scale-95">
                  <i className="fas fa-save mr-1"></i> Simpan
                </button>
                {isEditing && (
                  <button 
                    type="button" 
                    onClick={() => { setIsEditing(false); setFormData({ id: null, shift: 'Pagi', task: '' }); }}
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
        <div className="w-full md:w-2/3 space-y-6">
          {isLoading ? (
             <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-12 text-center text-slate-400">
               <i className="fas fa-circle-notch fa-spin text-2xl text-blue-500 mb-3" /><br/>
               Memuat Standar Operasional Prosedur...
             </div>
          ) : (
            Object.keys(groupedSops).map(shift => (
              <div key={shift} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="bg-slate-50 px-6 py-3 border-b border-slate-100">
                  <h3 className="text-xs font-black uppercase tracking-widest text-slate-700 flex items-center gap-2">
                    <i className="fas fa-clock text-blue-500"></i> SHIFT {shift.toUpperCase()}
                  </h3>
                </div>
                <ul className="divide-y divide-slate-50">
                  {groupedSops[shift].length === 0 ? (
                    <li className="p-6 text-center text-xs text-slate-400 italic">Belum ada tugas untuk shift ini.</li>
                  ) : (
                    groupedSops[shift].map((sop, idx) => (
                      <li key={sop.id} className="p-4 hover:bg-blue-50/50 transition-colors flex items-start gap-4">
                        <span className="w-6 h-6 shrink-0 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-[10px] font-black">{idx + 1}</span>
                        <p className="flex-1 text-sm font-medium text-slate-700 mt-0.5">{sop.task}</p>
                        <div className="flex gap-2 shrink-0">
                          <button onClick={() => handleEdit(sop)} className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white transition-all text-xs border border-amber-100 shadow-sm">
                            <i className="fas fa-edit"></i>
                          </button>
                          <button onClick={() => handleDelete(sop.id)} className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all text-xs border border-red-100 shadow-sm">
                            <i className="fas fa-trash"></i>
                          </button>
                        </div>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>

      <ConfirmModal 
        isOpen={confirmModal.isOpen}
        title="Hapus Titik SOP"
        message="Yakin ingin menghapus tugas ini dari SOP? Tindakan ini bersifat permanen."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
