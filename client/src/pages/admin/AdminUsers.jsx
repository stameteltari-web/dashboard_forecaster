import React, { useState, useEffect } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../../components/Modals';

const ROLE_OPTIONS = [
  { value: 'forecaster', label: 'Forecaster / Observer', color: 'bg-green-100 text-green-700' },
  { value: 'teknisi', label: 'Teknisi', color: 'bg-orange-100 text-orange-700' },
  { value: 'admin', label: 'Administrator', color: 'bg-blue-100 text-blue-700' },
  { value: 'superadmin', label: 'Super Admin', color: 'bg-purple-100 text-purple-700' },
];

const OPERATIONAL_ROLES = new Set(['forecaster', 'observer', 'teknisi']);

const EMPTY_FORM = {
  id: null,
  username: '',
  password: '',
  roles: ['forecaster'],
  is_active_schedule: true,
  nip: '',
  display_name: '',
};

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const { showToast } = useToast();
  const { user: currentUser } = useAuth();

  const currentUserRoles = Array.isArray(currentUser?.roles) && currentUser.roles.length > 0
    ? currentUser.roles
    : (currentUser?.role ? [currentUser.role] : []);
  const isSuperAdmin = currentUserRoles.includes('superadmin');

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
    const rawRoles = Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [user.role];
    const uRoles = [...new Set(rawRoles.map((r) => (r === 'observer' ? 'forecaster' : r)))];
    setFormData({
      id: user.id,
      username: user.username,
      password: '',
      roles: uRoles,
      is_active_schedule: typeof user.is_active_schedule === 'boolean'
        ? user.is_active_schedule
        : uRoles.some((r) => OPERATIONAL_ROLES.has(r)),
      nip: user.nip || '',
      display_name: user.display_name || '',
    });
    setIsEditing(true);
  };

  const toggleRole = (roleVal) => {
    setFormData((prev) => {
      const exists = prev.roles.includes(roleVal);
      let nextRoles = exists
        ? prev.roles.filter((r) => r !== roleVal)
        : [...prev.roles, roleVal];
      if (nextRoles.length === 0) nextRoles = [roleVal];

      const hasOp = nextRoles.some((r) => OPERATIONAL_ROLES.has(r));

      return {
        ...prev,
        roles: nextRoles,
        is_active_schedule: hasOp,
      };
    });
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
      const hasOp = formData.roles.some((r) => OPERATIONAL_ROLES.has(r));
      const payload = {
        roles: formData.roles,
        role: formData.roles.find((r) => OPERATIONAL_ROLES.has(r)) || formData.roles[0],
        is_active_schedule: formData.is_active_schedule,
        nip: hasOp ? formData.nip : undefined,
        display_name: formData.display_name || undefined,
      };
      if (isEditing) {
        await api.updateUser(formData.id, {
          ...payload,
          password: formData.password || undefined,
        });
        showToast('Pengguna diperbarui!', 'success');
      } else {
        if (!formData.password) {
          showToast('Password wajib diisi untuk pengguna baru', 'error');
          return;
        }
        await api.createUser({
          ...payload,
          username: formData.username,
          password: formData.password,
        });
        showToast('Pengguna ditambahkan!', 'success');
      }
      setIsEditing(false);
      setFormData(EMPTY_FORM);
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
              {isEditing ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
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
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">
                  Akses Role (Bisa Double Role)
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {ROLE_OPTIONS.filter((opt) => opt.value !== 'superadmin' || isSuperAdmin).map((opt) => {
                    const checked = formData.roles.includes(opt.value);
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                          checked
                            ? 'border-blue-500 bg-blue-50 text-blue-800'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRole(opt.value)}
                          className="rounded text-blue-600"
                        />
                        <span>{opt.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.is_active_schedule}
                  onChange={(e) => setFormData({ ...formData, is_active_schedule: e.target.checked })}
                  className="rounded text-blue-600"
                />
                <span>Masuk ke Matriks Jadwal Dinas</span>
              </label>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Nama Lengkap</label>
                <input
                  type="text"
                  value={formData.display_name}
                  onChange={e => setFormData({ ...formData, display_name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                  placeholder="Contoh: BUDI SANTOSO, S.Tr"
                />
              </div>

              {formData.roles.some((r) => OPERATIONAL_ROLES.has(r)) && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">NIP</label>
                  <input
                    type="text"
                    value={formData.nip}
                    onChange={e => setFormData({ ...formData, nip: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold font-mono focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                    placeholder="Contoh: 199001012015031001"
                  />
                </div>
              )}

              <div className="pt-2 flex gap-2">
                <button type="submit" className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[10px] py-3 rounded-xl shadow-md transition-all active:scale-95">
                  <i className="fas fa-save mr-1"></i> Simpan
                </button>
                {isEditing && (
                  <button
                    type="button"
                    onClick={() => { setIsEditing(false); setFormData(EMPTY_FORM); }}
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
                       <div className="flex items-center gap-3">
                         <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                           {u.avatar_path ? (
                             <img src={u.avatar_path} alt="" className="w-full h-full object-cover" />
                           ) : (
                             <i className={`fas fa-user text-xs ${u.role === 'forecaster' ? 'text-green-500' : 'text-blue-500'}`}></i>
                           )}
                         </div>
                         <div>
                           <div className="font-bold text-slate-700 text-sm">{u.display_name || u.username}</div>
                           <div className="text-[10px] text-slate-400 font-medium">
                             @{u.username}{u.nip ? ` • NIP: ${u.nip}` : ''} • Last Login: {u.last_login ? new Date(u.last_login).toLocaleDateString('id-ID') : '-'}
                           </div>
                         </div>
                       </div>
                    </td>
                    <td className="py-4 px-6">
                       <div className="flex flex-wrap items-center gap-1">
                         {(Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role]).map((r) => {
                           const opt = ROLE_OPTIONS.find((o) => o.value === r);
                           return (
                             <span
                               key={r}
                               className={`px-2 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase ${
                                 opt?.color || 'bg-slate-100 text-slate-600'
                               }`}
                             >
                               {r}
                             </span>
                           );
                         })}
                         {u.division && (
                           <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-600 uppercase">
                             {u.division}
                           </span>
                         )}
                         {!u.is_active_schedule && (
                           <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-50 text-amber-700">
                             Non-Matriks
                           </span>
                         )}
                       </div>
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
