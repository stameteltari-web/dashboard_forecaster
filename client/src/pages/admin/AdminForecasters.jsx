import React, { useState, useEffect, useRef } from 'react';
import api from '../../api/client';
import { useToast } from '../../context/ToastContext';
import { ConfirmModal } from '../../components/Modals';

export default function AdminForecasters() {
  const [forecasters, setForecasters] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [isUploadingTtd, setIsUploadingTtd] = useState(false);
  const [formData, setFormData] = useState({ id: null, name: '', nip: '', ttd: '' });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, id: null });
  const ttdInputRef = useRef(null);
  const { showToast } = useToast();

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await api.getForecasters();
      setForecasters(data);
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
    setFormData({
      id: forecaster.id,
      name: forecaster.name || '',
      nip: forecaster.nip || '',
      ttd: forecaster.ttd || '',
    });
    setIsEditing(true);
  };

  const handleDelete = (id) => {
    setConfirmModal({ isOpen: true, id });
  };

  const executeDelete = async () => {
    const id = confirmModal.id;
    setConfirmModal({ isOpen: false, id: null });
    try {
      await api.deleteForecaster(id);
      showToast('Forecaster berhasil dihapus', 'success');
      if (formData.id === id) {
        setIsEditing(false);
        setFormData({ id: null, name: '', nip: '', ttd: '' });
      }
      loadData();
    } catch (err) {
      showToast('Gagal menghapus forecaster', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isEditing || !formData.id) return;
    try {
      await api.updateForecaster(formData.id, {
        name: formData.name,
        nip: formData.nip,
      });
      showToast('Data forecaster diperbarui!', 'success');
      setIsEditing(false);
      setFormData({ id: null, name: '', nip: '', ttd: '' });
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan forecaster', 'error');
    }
  };

  const handleTtdUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !formData.id) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran file TTD maksimal 2MB', 'error');
      return;
    }
    setIsUploadingTtd(true);
    try {
      const fd = new FormData();
      fd.append('ttd', file);
      const res = await api.uploadForecasterTtd(formData.id, fd);
      setFormData((prev) => ({ ...prev, ttd: res.ttd }));
      showToast('Tanda tangan berhasil diunggah!', 'success');
      loadData();
    } catch (err) {
      showToast(err.message || 'Gagal mengunggah TTD', 'error');
    } finally {
      setIsUploadingTtd(false);
      if (ttdInputRef.current) ttdInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Info Banner */}
      <div className="bg-blue-50 border border-blue-100 rounded-2xl px-5 py-3.5 flex items-center gap-3">
        <i className="fas fa-info-circle text-blue-500"></i>
        <p className="text-xs font-medium text-blue-800">
          Daftar forecaster otomatis tersinkronisasi dengan akun pengguna ber-role <strong>Forecaster / Observer</strong>. Untuk menambah akun baru, gunakan menu <strong>Admin Users</strong>.
        </p>
      </div>

      {/* Edit Form (only shown when editing an existing forecaster) */}
      {isEditing && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 animate-fade-in-up">
          <h2 className="text-sm font-black uppercase tracking-widest mb-4 flex items-center gap-2 text-slate-700">
            <i className="fas fa-user-edit text-blue-500"></i>
            Edit Data Forecaster
          </h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Nama Lengkap</label>
              <input
                required
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                placeholder="Nama lengkap dengan gelar"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">NIP</label>
              <input
                type="text"
                value={formData.nip}
                onChange={(e) => setFormData({ ...formData, nip: e.target.value })}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all focus:outline-none"
                placeholder="Contoh: 199001012015031001"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Tanda Tangan (TTD)</label>
              <div className="flex items-center gap-2">
                {formData.ttd && (
                  <div className="h-10 w-20 bg-slate-50 border border-slate-200 rounded-lg p-1 flex items-center justify-center shrink-0">
                    <img src={formData.ttd} alt="TTD" className="max-h-full max-w-full object-contain" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => ttdInputRef.current?.click()}
                  disabled={isUploadingTtd}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-black uppercase tracking-widest text-[10px] py-3 px-4 rounded-xl transition-all"
                >
                  {isUploadingTtd ? (
                    <span><i className="fas fa-spinner fa-spin mr-1" /> Mengunggah...</span>
                  ) : (
                    <span><i className="fas fa-upload mr-1" /> {formData.ttd ? 'Ganti TTD' : 'Upload TTD'}</span>
                  )}
                </button>
                <input
                  ref={ttdInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleTtdUpload}
                  className="hidden"
                />
              </div>
            </div>

            <div className="md:col-span-3 flex gap-2 pt-2">
              <button
                type="submit"
                className="px-6 bg-blue-600 hover:bg-blue-700 text-white font-black uppercase tracking-widest text-[10px] py-3 rounded-xl shadow-md transition-all active:scale-95"
              >
                <i className="fas fa-save mr-1"></i> Simpan Perubahan
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setFormData({ id: null, name: '', nip: '', ttd: '' });
                }}
                className="px-6 bg-slate-100 hover:bg-slate-200 text-slate-600 font-black uppercase tracking-widest text-[10px] py-3 rounded-xl transition-all active:scale-95"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Table View */}
      <div className="w-full">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-slate-50 text-slate-500 uppercase font-black text-[10px] tracking-widest">
              <tr>
                <th className="py-4 px-6 border-b border-slate-100">Nama</th>
                <th className="py-4 px-6 border-b border-slate-100">Username</th>
                <th className="py-4 px-6 border-b border-slate-100">NIP</th>
                <th className="py-4 px-6 border-b border-slate-100">TTD</th>
                <th className="py-4 px-6 border-b border-slate-100 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan="5" className="py-8 text-center text-xs text-slate-400 italic">
                    <i className="fas fa-circle-notch fa-spin text-blue-500 text-xl mb-2" /><br />
                    Memuat data...
                  </td>
                </tr>
              ) : forecasters.length === 0 ? (
                <tr>
                  <td colSpan="5" className="py-8 text-center text-xs text-slate-400 italic">
                    Belum ada akun forecaster.
                  </td>
                </tr>
              ) : forecasters.map((f) => (
                <tr key={f.id} className="hover:bg-blue-50/50 transition-colors">
                  <td className="py-4 px-6 font-bold text-slate-700 text-sm">
                    {f.name}
                  </td>
                  <td className="py-4 px-6 font-mono text-xs text-slate-400">
                    @{f.username}
                  </td>
                  <td className="py-4 px-6 font-mono text-xs text-slate-500">
                    {f.nip || '-'}
                  </td>
                  <td className="py-4 px-6">
                    {f.ttd ? (
                      <div className="h-9 w-20 bg-slate-50 border border-slate-200 rounded-lg p-1 flex items-center justify-center">
                        <img src={f.ttd} alt={`TTD ${f.name}`} className="max-h-full max-w-full object-contain" />
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 italic">Belum ada TTD</span>
                    )}
                  </td>
                  <td className="py-4 px-6 text-right space-x-2">
                    <button
                      onClick={() => handleEdit(f)}
                      title="Edit Data & TTD"
                      className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white transition-all text-xs border border-amber-100 shadow-sm"
                    >
                      <i className="fas fa-edit"></i>
                    </button>
                    <button
                      onClick={() => handleDelete(f.id)}
                      title="Hapus Akun Forecaster"
                      className="w-8 h-8 rounded-lg bg-red-50 text-red-600 hover:bg-red-500 hover:text-white transition-all text-xs border border-red-100 shadow-sm"
                    >
                      <i className="fas fa-trash"></i>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title="Hapus Forecaster"
        message="Yakin ingin menghapus akun forecaster ini dari sistem? Tindakan ini tidak bisa dibatalkan."
        onConfirm={executeDelete}
        onCancel={() => setConfirmModal({ isOpen: false, id: null })}
      />
    </div>
  );
}
