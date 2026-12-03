import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../api/client';
import SupergraphicPattern from '../components/shared/SupergraphicPattern';

export default function ForecasterProfilePage() {
  const { user, verifyAuth } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef(null);
  const ttdInputRef = useRef(null);

  const [profile, setProfile] = useState({
    display_name: '',
    nip: '',
    motto: '',
    avatar_path: '',
    ttd_path: '',
  });
  const [passwords, setPasswords] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingTtd, setIsUploadingTtd] = useState(false);
  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'password'

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const data = await api.getProfile();
      setProfile({
        display_name: data.display_name || '',
        nip: data.nip || '',
        motto: data.motto || '',
        avatar_path: data.avatar_path || '',
        ttd_path: data.ttd_path || '',
      });
    } catch (err) {
      showToast('Gagal memuat profil', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const payload = {
        display_name: profile.display_name,
        nip: profile.nip,
        motto: profile.motto,
      };
      await api.updateProfile(payload);
      showToast('Profil berhasil diperbarui!', 'success');
      verifyAuth(); // Refresh user data in context
    } catch (err) {
      showToast(err.message || 'Gagal menyimpan profil', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwords.new_password !== passwords.confirm_password) {
      showToast('Konfirmasi password tidak cocok', 'error');
      return;
    }
    if (passwords.new_password.length < 6) {
      showToast('Password baru minimal 6 karakter', 'error');
      return;
    }
    setIsSaving(true);
    try {
      await api.updateProfile({
        display_name: profile.display_name,
        motto: profile.motto,
        current_password: passwords.current_password,
        new_password: passwords.new_password,
      });
      showToast('Password berhasil diubah!', 'success');
      setPasswords({ current_password: '', new_password: '', confirm_password: '' });
    } catch (err) {
      showToast(err.message || 'Gagal mengubah password', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran file maksimal 2MB', 'error');
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      const result = await api.uploadAvatar(formData);
      setProfile(prev => ({ ...prev, avatar_path: result.avatar_path }));
      showToast('Foto profil berhasil diperbarui!', 'success');
      verifyAuth();
    } catch (err) {
      showToast(err.message || 'Gagal mengunggah foto', 'error');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleTtdUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran file TTD maksimal 2MB', 'error');
      return;
    }

    setIsUploadingTtd(true);
    try {
      const formData = new FormData();
      formData.append('ttd', file);
      const result = await api.uploadProfileTtd(formData);
      setProfile(prev => ({ ...prev, ttd_path: result.ttd_path }));
      showToast('Tanda tangan berhasil diunggah!', 'success');
      verifyAuth();
    } catch (err) {
      showToast(err.message || 'Gagal mengunggah TTD', 'error');
    } finally {
      setIsUploadingTtd(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-[#1A499A]">
          <i className="fas fa-circle-notch fa-spin text-4xl"></i>
          <span className="text-xs font-black tracking-widest uppercase text-[#182168]">Memuat Profil...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6 animate-fade-in-up pb-8">
      {/* Header Card */}
      <div className="bg-[#182168] rounded-2xl p-6 text-white relative overflow-hidden shadow-lg border border-[#1A499A]/40">
        <SupergraphicPattern position="bottom-right" size="sm" variant="dark" opacity={0.07} />
        <div className="relative z-10 flex items-center gap-5">
          {/* Avatar */}
          <div className="relative group">
            <div className="w-20 h-20 rounded-2xl bg-white/10 border-2 border-[#4D99D3]/40 overflow-hidden shadow-lg flex items-center justify-center">
              {profile.avatar_path ? (
                <img src={profile.avatar_path} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <i className="fas fa-user text-3xl text-[#4D99D3]"></i>
              )}
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploadingAvatar}
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-lg bg-[#FAC016] text-[#182168] flex items-center justify-center shadow-md hover:bg-[#FAC016]/80 transition-all text-xs"
            >
              {isUploadingAvatar ? <i className="fas fa-spinner fa-spin" /> : <i className="fas fa-camera" />}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarUpload}
              className="hidden"
            />
          </div>

          {/* Info */}
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-black tracking-tight truncate">
              {profile.display_name || user?.username || 'Forecaster'}
            </h1>
            <p className="text-[10px] font-bold text-[#4D99D3] uppercase tracking-widest mt-1">
              @{user?.username} • {user?.role === 'forecaster' ? 'Forecaster / Observer' : user?.role}
            </p>
            {profile.motto && (
              <p className="text-xs text-white/70 mt-2 italic truncate">
                "{profile.motto}"
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
        <button
          onClick={() => setActiveTab('profile')}
          className={`flex-1 py-2.5 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${
            activeTab === 'profile'
              ? 'bg-white text-[#182168] shadow-sm'
              : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <i className="fas fa-user-edit mr-1.5" /> Profil
        </button>
        <button
          onClick={() => setActiveTab('password')}
          className={`flex-1 py-2.5 rounded-lg text-xs font-black uppercase tracking-widest transition-all ${
            activeTab === 'password'
              ? 'bg-white text-[#182168] shadow-sm'
              : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <i className="fas fa-lock mr-1.5" /> Ganti Password
        </button>
      </div>

      {/* Profile Tab */}
      {activeTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
          <h2 className="text-sm font-black uppercase tracking-widest text-slate-700 flex items-center gap-2">
            <i className="fas fa-id-card text-[#4D99D3]" /> Informasi Profil
          </h2>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Nama Tampilan</label>
            <input
              type="text"
              value={profile.display_name}
              onChange={e => setProfile(prev => ({ ...prev, display_name: e.target.value }))}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-[#4D99D3]/20 focus:border-[#4D99D3] transition-all focus:outline-none"
              placeholder="Nama yang akan ditampilkan"
              maxLength={100}
            />
            <p className="text-[10px] text-slate-400 mt-1 ml-1">Nama ini akan tampil di profil Anda & daftar forecaster</p>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">NIP</label>
            <input
              type="text"
              value={profile.nip}
              onChange={e => setProfile(prev => ({ ...prev, nip: e.target.value }))}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold font-mono focus:ring-2 focus:ring-[#4D99D3]/20 focus:border-[#4D99D3] transition-all focus:outline-none"
              placeholder="Contoh: 199001012015031001"
              maxLength={50}
            />
            <p className="text-[10px] text-slate-400 mt-1 ml-1">Digunakan pada dokumen prakiraan / peringatan dini</p>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Tanda Tangan (TTD)</label>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="w-36 h-20 bg-white border border-slate-200 rounded-lg flex items-center justify-center p-2 overflow-hidden shrink-0">
                {profile.ttd_path ? (
                  <img src={profile.ttd_path} alt="TTD" className="max-w-full max-h-full object-contain" />
                ) : (
                  <span className="text-[10px] text-slate-400 italic text-center">Belum ada TTD</span>
                )}
              </div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => ttdInputRef.current?.click()}
                  disabled={isUploadingTtd}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#1A499A] hover:bg-[#182168] text-white rounded-lg text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-60"
                >
                  {isUploadingTtd ? (
                    <><i className="fas fa-spinner fa-spin" /> Mengunggah...</>
                  ) : (
                    <><i className="fas fa-signature" /> {profile.ttd_path ? 'Ganti Gambar TTD' : 'Upload Gambar TTD'}</>
                  )}
                </button>
                <p className="text-[10px] text-slate-400">Format PNG/JPG/WEBP (disarankan PNG transparan), maks. 2MB</p>
                <input
                  ref={ttdInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleTtdUpload}
                  className="hidden"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">
              Motto Kerja
              <span className="ml-2 text-[#8DC341] normal-case tracking-normal font-medium">• Muncul di ticker, hanya Anda yang bisa melihat</span>
            </label>
            <textarea
              value={profile.motto}
              onChange={e => setProfile(prev => ({ ...prev, motto: e.target.value }))}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-[#4D99D3]/20 focus:border-[#4D99D3] transition-all focus:outline-none resize-none"
              placeholder='Contoh: "Bekerja dengan integritas, melayani dengan sepenuh hati"'
              rows={3}
              maxLength={200}
            />
            <p className="text-[10px] text-slate-400 mt-1 ml-1">{profile.motto.length}/200 karakter</p>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full bg-[#1A499A] hover:bg-[#182168] text-white font-black uppercase tracking-widest text-[10px] py-3.5 rounded-xl shadow-md transition-all active:scale-[0.98] disabled:opacity-70"
          >
            {isSaving ? (
              <span className="flex items-center justify-center gap-2"><i className="fas fa-spinner fa-spin" /> Menyimpan...</span>
            ) : (
              <span className="flex items-center justify-center gap-2"><i className="fas fa-save" /> Simpan Perubahan</span>
            )}
          </button>
        </form>
      )}

      {/* Password Tab */}
      {activeTab === 'password' && (
        <form onSubmit={handleChangePassword} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
          <h2 className="text-sm font-black uppercase tracking-widest text-slate-700 flex items-center gap-2">
            <i className="fas fa-key text-[#FAC016]" /> Ganti Password
          </h2>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Password Saat Ini</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                <i className="fas fa-lock"></i>
              </span>
              <input
                type="password"
                value={passwords.current_password}
                onChange={e => setPasswords(prev => ({ ...prev, current_password: e.target.value }))}
                className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold focus:ring-2 focus:ring-[#4D99D3]/20 focus:border-[#4D99D3] transition-all focus:outline-none"
                placeholder="Masukkan password saat ini"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Password Baru</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                <i className="fas fa-key"></i>
              </span>
              <input
                type="password"
                value={passwords.new_password}
                onChange={e => setPasswords(prev => ({ ...prev, new_password: e.target.value }))}
                className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold focus:ring-2 focus:ring-[#4D99D3]/20 focus:border-[#4D99D3] transition-all focus:outline-none"
                placeholder="Minimal 6 karakter"
                required
                minLength={6}
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Konfirmasi Password Baru</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                <i className="fas fa-check-circle"></i>
              </span>
              <input
                type="password"
                value={passwords.confirm_password}
                onChange={e => setPasswords(prev => ({ ...prev, confirm_password: e.target.value }))}
                className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold focus:ring-2 focus:ring-[#4D99D3]/20 focus:border-[#4D99D3] transition-all focus:outline-none"
                placeholder="Ulangi password baru"
                required
                minLength={6}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full bg-[#DD101A] hover:bg-[#DD101A]/90 text-white font-black uppercase tracking-widest text-[10px] py-3.5 rounded-xl shadow-md transition-all active:scale-[0.98] disabled:opacity-70"
          >
            {isSaving ? (
              <span className="flex items-center justify-center gap-2"><i className="fas fa-spinner fa-spin" /> Mengubah Password...</span>
            ) : (
              <span className="flex items-center justify-center gap-2"><i className="fas fa-shield-alt" /> Ubah Password</span>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
