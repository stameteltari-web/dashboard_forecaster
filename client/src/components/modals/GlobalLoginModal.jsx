import React, { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import api from '@/api/client';
import { Button, Field, fieldClass } from '@/components/form';

const PERAN_PETUGAS = ['forecaster', 'observer', 'teknisi'];
const HALAMAN_LOGIN = ['/login', '/forecaster-login'];

function rolesOf(user) {
  if (Array.isArray(user?.roles) && user.roles.length) return user.roles;
  return user?.role ? [user.role] : [];
}

/** Akun khusus admin mengetik username; akun petugas memilih nama. Tanpa akun: mengikuti halaman yang dibuka. */
function isAdminLogin(user) {
  const roles = rolesOf(user);
  if (roles.length) return !roles.some((r) => PERAN_PETUGAS.includes(r));
  return window.location.pathname.startsWith('/admin');
}

/** Jendela login saat sesi habis (401) tanpa meninggalkan halaman, supaya isian form tidak hilang. */
export default function GlobalLoginModal() {
  const [isOpen, setIsOpen] = useState(false);
  const { user } = useAuth();

  useEffect(() => {
    const handleUnauthorized = () => {
      if (!HALAMAN_LOGIN.includes(window.location.pathname)) setIsOpen(true);
    };
    window.addEventListener('unauthorized', handleUnauthorized);
    return () => window.removeEventListener('unauthorized', handleUnauthorized);
  }, []);

  if (!isOpen) return null;
  return <LoginDialog user={user} onClose={() => setIsOpen(false)} />;
}

function LoginDialog({ user, onClose }) {
  const { login } = useAuth();
  const [admin, setAdmin] = useState(() => isAdminLogin(user));
  // Nama petugas yang sesinya habis langsung terpilih.
  const [petugas, setPetugas] = useState(admin ? '' : user?.username || '');
  const [usernameAdmin, setUsernameAdmin] = useState('');
  const [password, setPassword] = useState('');
  const [accounts, setAccounts] = useState(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let aktif = true;
    api.getForecasterAccounts()
      .then((list) => { if (aktif) setAccounts(Array.isArray(list) ? list : []); })
      .catch(() => {
        if (!aktif) return;
        setAccounts([]);
        setError('Gagal memuat daftar akun petugas.');
      });
    return () => { aktif = false; };
  }, []);

  // Akun yang sedang dipakai tetap bisa dipilih walau daftar belum atau gagal dimuat.
  const daftar = accounts || [];
  const pilihan = admin || !user?.username || daftar.some((a) => a.username === user.username)
    ? daftar
    : [{ id: user.id, username: user.username, display_name: user.display_name }, ...daftar];

  const gantiForm = () => {
    setAdmin((v) => !v);
    setPassword('');
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await login(admin ? usernameAdmin.trim() : petugas, password);
      onClose();
    } catch (err) {
      setError(err.message || 'Login gagal, periksa nama dan password.');
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[50000] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
      <div role="dialog" aria-modal="true" aria-labelledby="login-ulang-judul" className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 sm:p-8 animate-fade-in-up">
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition"
        >
          <i className="fas fa-times" aria-hidden="true" />
        </button>

        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-[#1A499A]/10 flex items-center justify-center mx-auto mb-3">
            <i className={`fas ${admin ? 'fa-user-shield' : 'fa-cloud-sun'} text-2xl text-[#1A499A]`} aria-hidden="true" />
          </div>
          <h2 id="login-ulang-judul" className="text-xl font-semibold text-[#182168]">{admin ? 'Login Admin' : 'Login Petugas'}</h2>
          <p className="text-sm text-slate-600 mt-1">
            {user ? 'Sesi login Anda sudah habis. Masuk lagi untuk melanjutkan.' : 'Silakan login untuk melanjutkan.'}
          </p>
        </div>

        {error && (
          <p role="alert" className="mb-4 rounded-xl border border-[#DD101A]/30 bg-[#DD101A]/10 px-3.5 py-2.5 text-sm font-semibold text-[#DD101A]">{error}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {admin ? (
            <Field label="Username" htmlFor="login-ulang-username">
              <input
                id="login-ulang-username"
                type="text"
                autoComplete="username"
                autoFocus
                required
                value={usernameAdmin}
                onChange={(e) => setUsernameAdmin(e.target.value)}
                placeholder="Masukkan username"
                className={fieldClass()}
              />
            </Field>
          ) : (
            <Field label="Nama petugas" htmlFor="login-ulang-petugas">
              <select
                id="login-ulang-petugas"
                required
                value={petugas}
                onChange={(e) => setPetugas(e.target.value)}
                className={fieldClass()}
              >
                <option value="">{accounts ? 'Pilih nama petugas' : 'Memuat daftar petugas...'}</option>
                {pilihan.map((acc) => (
                  <option key={acc.id} value={acc.username}>{acc.display_name || acc.username}</option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Password" htmlFor="login-ulang-password">
            <input
              key={admin ? 'admin' : 'petugas'}
              id="login-ulang-password"
              type="password"
              autoComplete="current-password"
              autoFocus={!admin && Boolean(petugas)}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password"
              className={fieldClass()}
            />
          </Field>

          <Button type="submit" variant="navy" size="lg" loading={isLoading} className="w-full">
            {isLoading ? 'Sedang login...' : 'Masuk'}
          </Button>
        </form>

        <button type="button" onClick={gantiForm} className="mt-4 w-full text-center text-sm font-semibold text-[#1A499A] hover:underline">
          {admin ? 'Masuk sebagai petugas' : 'Masuk sebagai admin'}
        </button>
      </div>
    </div>
  );
}
