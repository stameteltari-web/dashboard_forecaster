import React, { useState, useEffect } from 'react';
import { Plus, UserRound } from 'lucide-react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../../components/Modals';
import { AdminFormPanel, AdminPageActions, AdminTable, RowActions, SearchField } from '@/components/admin/ui';
import { Badge, Button, Field, PANEL_CLASS, fieldClass } from '@/components/form';

const ROLE_OPTIONS = [
  { value: 'forecaster', label: 'Forecaster / Observer', short: 'Forecaster', tone: 'success' },
  { value: 'teknisi', label: 'Teknisi', short: 'Teknisi', tone: 'orange' },
  { value: 'admin', label: 'Administrator', short: 'Admin', tone: 'info' },
  { value: 'superadmin', label: 'Super Admin', short: 'Super Admin', tone: 'navy' },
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
  const [panelOpen, setPanelOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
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
    setPanelOpen(true);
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

  const closePanel = () => {
    setPanelOpen(false);
    setIsEditing(false);
    setFormData(EMPTY_FORM);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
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
      closePanel();
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan pengguna', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const rolesOf = (u) => (Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role]);
  // Sama dengan aturan server: akun superadmin hanya oleh superadmin, admin hanya menghapus forecaster.
  const canEdit = (u) => isSuperAdmin || !rolesOf(u).includes('superadmin');
  const canDelete = (u) => u.id !== currentUser?.id && (isSuperAdmin || (canEdit(u) && u.role === 'forecaster'));

  const keyword = search.trim().toLowerCase();
  const filtered = users.filter((u) =>
    (!roleFilter || rolesOf(u).some((r) => r === roleFilter || (roleFilter === 'forecaster' && r === 'observer')))
    && (!keyword || [u.display_name, u.username, u.nip].some((v) => String(v || '').toLowerCase().includes(keyword))));

  const columns = [
    {
      key: 'user',
      header: 'Pengguna',
      render: (u) => (
        <div className="flex items-center gap-3 min-w-[200px]">
          <span className="w-9 h-9 rounded-xl bg-[#1A499A]/10 text-[#1A499A] flex items-center justify-center overflow-hidden shrink-0">
            {u.avatar_path ? <img src={u.avatar_path} alt="" className="w-full h-full object-cover" /> : <UserRound size={18} aria-hidden="true" />}
          </span>
          <div>
            <div className="font-semibold">{u.display_name || u.username}</div>
            <div className="text-xs text-slate-600">@{u.username}{u.nip ? ` · NIP ${u.nip}` : ''}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'roles',
      header: 'Hak akses',
      render: (u) => (
        <div className="flex flex-wrap gap-1.5">
          {rolesOf(u).map((r) => {
            const opt = ROLE_OPTIONS.find((o) => o.value === r);
            return <Badge key={r} tone={opt?.tone}>{opt?.short || r}</Badge>;
          })}
        </div>
      ),
    },
    {
      key: 'division',
      header: 'Divisi',
      render: (u) => (
        <div className="whitespace-nowrap">
          {u.division || '-'}
          {!u.is_active_schedule && <div className="text-xs text-slate-600">Tidak masuk jadwal</div>}
        </div>
      ),
    },
    {
      key: 'last_login',
      header: 'Login terakhir',
      className: 'whitespace-nowrap',
      render: (u) => (u.last_login ? new Date(u.last_login).toLocaleDateString('id-ID') : 'Belum pernah'),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      sticky: true,
      render: (u) => (
        <RowActions
          name={u.username}
          onEdit={canEdit(u) ? () => handleEdit(u) : undefined}
          onDelete={canDelete(u) ? () => handleDelete(u.id) : undefined}
        />
      ),
    },
  ];

  const setField = (key) => (e) => setFormData((prev) => ({ ...prev, [key]: e.target.value }));

  return (
    <div className="space-y-6">
      <AdminPageActions>
        <Button size="sm" icon={Plus} onClick={() => setPanelOpen(true)}>Tambah Pengguna</Button>
      </AdminPageActions>

      <AdminTable
        columns={columns}
        rows={filtered}
        loading={isLoading}
        emptyText={users.length > 0 ? 'Tidak ada pengguna yang cocok.' : 'Belum ada data pengguna.'}
        resetKey={`${keyword}|${roleFilter}`}
        toolbar={(
          <>
            <SearchField value={search} onChange={setSearch} placeholder="Cari nama, username, atau NIP" className="w-full sm:w-80" />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter hak akses"
              className={fieldClass({ size: 'sm', className: 'sm:!w-52' })}
            >
              <option value="">Semua hak akses</option>
              {ROLE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </>
        )}
      />

      {panelOpen && (
        <AdminFormPanel
          title={isEditing ? 'Edit Pengguna' : 'Tambah Pengguna'}
          subtitle={isEditing ? `@${formData.username}` : undefined}
          onClose={closePanel}
          onSubmit={handleSubmit}
          saving={isSaving}
        >
          <Field label="Username" htmlFor="user-username" required>
            <input id="user-username" required disabled={isEditing} autoComplete="off" value={formData.username} onChange={setField('username')} className={fieldClass()} />
          </Field>
          <Field
            label={isEditing ? 'Password baru' : 'Password'}
            htmlFor="user-password"
            required={!isEditing}
            hint={isEditing ? 'Kosongkan bila tidak diubah.' : undefined}
          >
            <input id="user-password" type="password" autoComplete="new-password" value={formData.password} onChange={setField('password')} className={fieldClass()} />
          </Field>
          <Field label="Nama lengkap" htmlFor="user-name">
            <input id="user-name" value={formData.display_name} onChange={setField('display_name')} placeholder="Contoh: BUDI SANTOSO, S.Tr" className={fieldClass()} />
          </Field>
          <Field label="Hak akses" hint="Boleh lebih dari satu.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ROLE_OPTIONS.filter((opt) => opt.value !== 'superadmin' || isSuperAdmin).map((opt) => {
                const checked = formData.roles.includes(opt.value);
                return (
                  <label
                    key={opt.value}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-[13px] font-semibold cursor-pointer transition ${
                      checked ? 'border-[#1A499A] bg-[#1A499A]/5 text-[#182168]' : 'border-[#E6E7E8] bg-white text-slate-600'
                    }`}
                  >
                    <input type="checkbox" checked={checked} onChange={() => toggleRole(opt.value)} className="accent-[#1A499A]" />
                    {opt.label}
                  </label>
                );
              })}
            </div>
          </Field>
          {formData.roles.some((r) => OPERATIONAL_ROLES.has(r)) && (
            <Field label="NIP" htmlFor="user-nip">
              <input id="user-nip" value={formData.nip} onChange={setField('nip')} placeholder="Contoh: 199001012015031001" className={fieldClass()} />
            </Field>
          )}
          <label className={`${PANEL_CLASS} flex items-center gap-2 px-3 py-2.5 text-[13px] font-semibold text-[#182168] cursor-pointer`}>
            <input
              type="checkbox"
              checked={formData.is_active_schedule}
              onChange={(e) => setFormData((prev) => ({ ...prev, is_active_schedule: e.target.checked }))}
              className="accent-[#1A499A]"
            />
            Masukkan ke matriks jadwal dinas
          </label>
        </AdminFormPanel>
      )}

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
