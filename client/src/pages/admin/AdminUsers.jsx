import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../../components/Modals';

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({ id: null, username: '', password: '', role: 'admin' });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();
  const { user: currentUser } = useAuth();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getUsers();
      setUsers(data);
    } catch (err) {
      showToast('Gagal memuat data pengguna', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleEdit = (user) => {
    setFormData({ id: user.id, username: user.username, password: '', role: user.role });
    setIsEditing(true);
  };

  const handleDelete = async (id) => {
    if (id === currentUser?.id) {
      showToast('Tidak bisa menghapus akun Anda sendiri.', 'error');
      return;
    }
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteUser(id);
      showToast('Pengguna berhasil dihapus', 'success');
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menghapus pengguna', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        await api.updateUser(formData.id, { 
          password: formData.password || undefined, 
          role: formData.role 
        });
        showToast('Pengguna diperbarui!', 'success');
      } else {
        if (!formData.password) {
          showToast('Password wajib diisi untuk pengguna baru', 'error');
          return;
        }
        await api.createUser({ 
          username: formData.username, 
          password: formData.password, 
          role: formData.role 
        });
        showToast('Pengguna ditambahkan!', 'success');
      }
      setIsEditing(false);
      setFormData({ id: null, username: '', password: '', role: 'admin' });
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan pengguna', 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col md:flex-row gap-6">
        {/* Form Modal/Card */}
        <div className="w-full md:w-1/3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sticky top-24">
            <h2 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2 text-slate-700">
              <i className="fas fa-user-shield text-blue-500"></i>
              {isEditing ? 'Edit Pengguna' : 'Tambah Admin Baru'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Username</label>
                <input 
                   required
                   disabled={isEditing}
                   type="text" 
                   value={formData.username}
                   onChange={e => setFormData({ ...formData, username: e.target.value })}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none disabled:opacity-50"
                   placeholder="Username unik"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">
                  {isEditing ? 'Password Baru (Opsional)' : 'Password'}
                </label>
                <input 
                   type="password" 
                   value={formData.password}
                   onChange={e => setFormData({ ...formData, password: e.target.value })}
                   className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                   placeholder={isEditing ? 'Kosongkan jika tidak ubah' : 'Masukkan password'}
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Role</label>
                <select 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                  value={formData.role}
                  onChange={(e) => setFormData({...formData, role: e.target.value})}
                >
                  <option value="admin">Administrator</option>
                  <option value="superadmin">Super Admin</option>
                </select>
              </div>
              
              <div className="pt-2 flex gap-2">
                <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[10px] py-3 rounded-xl shadow-md transition-all active:scale-95">
                  <i className="fas fa-save mr-1"></i> Simpan
                </button>
                {isEditing && (
                  <button 
                    type="button" 
                    onClick={() => { setIsEditing(false); setFormData({ id: null, username: '', password: '', role: 'admin' }); }}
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
              <thead className="bg-slate-50 text-slate-500 uppercase font-black text-[9px] tracking-widest">
                <tr>
                  <th className="py-4 px-6 border-b border-slate-100">User Info</th>
                  <th className="py-4 px-6 border-b border-slate-100">Akses Role</th>
                  <th className="py-4 px-6 border-b border-slate-100 text-right">Aksi</th>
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
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan="3" className="py-8 text-center text-xs text-slate-400 italic">
                      Belum ada data pengguna admin.
                    </td>
                  </tr>
                ) : users.map(u => (
                  <tr key={u.id} className="hover:bg-blue-50/50 transition-colors">
                    <td className="py-4 px-6">
                       <div className="font-bold text-slate-700 text-sm">{u.username}</div>
                       <div className="text-[10px] text-slate-400 font-medium">Last Login: {new Date(u.last_login).toLocaleDateString('id-ID')}</div>
                    </td>
                    <td className="py-4 px-6">
                       <span className={`px-2 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase ${u.role === 'superadmin' ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-600'}`}>
                         {u.role}
                       </span>
                    </td>
                    <td className="py-4 px-6 text-right space-x-2">
                       <button onClick={() => handleEdit(u)} className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white transition-all text-xs border border-amber-100 shadow-sm">
                         <i className="fas fa-edit"></i>
                       </button>
                       {u.id !== currentUser?.id && (
                         <button onClick={() => handleDelete(u.id)} className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all text-xs border border-red-100 shadow-sm">
                           <i className="fas fa-trash"></i>
                         </button>
                       )}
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
        title="Hapus Pengguna"
        message="Yakin ingin menghapus akses pengguna ini? Pengguna tidak akan bisa login lagi."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
