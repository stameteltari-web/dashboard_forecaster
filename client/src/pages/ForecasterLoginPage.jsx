import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import SupergraphicPattern from '../components/shared/SupergraphicPattern';

export default function ForecasterLoginPage() {
  const [accounts, setAccounts] = useState([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchAccounts = async () => {
      try {
        const list = await api.getForecasterAccounts();
        setAccounts(Array.isArray(list) ? list : []);
      } catch (err) {
        setError('Gagal memuat daftar akun forecaster.');
      } finally {
        setLoadingAccounts(false);
      }
    };
    fetchAccounts();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username) {
      setError('Silakan pilih nama forecaster/observer terlebih dahulu.');
      return;
    }
    setError('');
    setIsLoading(true);

    try {
      await login(username, password);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Login gagal, periksa username dan password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1A499A] to-[#182168] flex items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative Elements */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-[#4D99D3]/30 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[40%] h-[40%] bg-[#8DC341]/15 blur-[100px] rounded-full pointer-events-none" />
      <SupergraphicPattern position="bottom-right" size="lg" variant="dark" opacity={0.07} />
      <SupergraphicPattern position="top-left" size="md" variant="dark" opacity={0.05} />

      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-8 relative z-10 animate-fade-in-up overflow-hidden border border-[#E6E7E8]">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#8DC341] via-[#4D99D3] to-[#1A499A]" />
        <SupergraphicPattern position="top-right" size="sm" variant="light" opacity={0.04} />

        <div className="text-center mb-8 relative z-10">
          <div className="w-16 h-16 bg-[#8DC341]/10 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-[#8DC341]/30 shadow-sm">
            <i className="fas fa-cloud-sun text-2xl text-[#1A499A]"></i>
          </div>
          <h2 className="text-2xl font-black text-[#182168] tracking-tighter uppercase">Login Forecaster</h2>
          <p className="text-xs text-slate-500 mt-1 font-medium">Portal Forecaster BMKG El Tari — Observer & Prakirawan</p>
        </div>

        {error && (
          <div className="bg-[#DD101A]/10 border-l-4 border-[#DD101A] p-4 mb-6 rounded-r-xl animate-row relative z-10">
            <p className="text-xs font-bold text-[#DD101A] flex items-center gap-2">
              <i className="fas fa-exclamation-circle" /> {error}
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5 relative z-10">
          <div>
            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5 pl-1">
              Pilih Nama Forecaster / Observer
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                <i className="fas fa-user"></i>
              </span>
              <select
                value={username}
                onChange={e => setUsername(e.target.value)}
                disabled={loadingAccounts}
                className="w-full pl-11 pr-10 py-3.5 bg-slate-50 border border-[#E6E7E8] rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#8DC341]/30 focus:border-[#8DC341] transition-all appearance-none disabled:opacity-60"
                required
              >
                <option value="">
                  {loadingAccounts
                    ? 'Memuat daftar forecaster...'
                    : accounts.length === 0
                      ? 'Belum ada akun forecaster'
                      : '-- Pilih Forecaster / Observer --'}
                </option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.username}>
                    {acc.display_name || acc.username}
                  </option>
                ))}
              </select>
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                <i className="fas fa-chevron-down text-xs"></i>
              </span>
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5 pl-1">Password</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                <i className="fas fa-lock"></i>
              </span>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-[#E6E7E8] rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#8DC341]/30 focus:border-[#8DC341] transition-all placeholder:font-normal placeholder:text-slate-400/70"
                placeholder="Masukkan password"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading || loadingAccounts}
            className="w-full bg-gradient-to-r from-[#1A499A] to-[#182168] hover:from-[#182168] hover:to-[#1A499A] text-white font-black uppercase tracking-wider text-xs py-4 rounded-xl shadow-lg transition-all active:scale-[0.98] mt-2 relative overflow-hidden group disabled:opacity-70"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <i className="fas fa-spinner fa-spin" /> Sedang login...
              </span>
            ) : (
              <span className="flex items-center justify-center gap-2">
                <i className="fas fa-cloud-sun" /> Masuk sebagai Forecaster <i className="fas fa-arrow-right transition-transform group-hover:translate-x-1" />
              </span>
            )}
          </button>
        </form>

        <div className="mt-8 text-center border-t border-slate-100 pt-6 relative z-10">
          <button onClick={() => navigate('/')} className="text-[10px] font-bold text-slate-400 hover:text-[#1A499A] uppercase tracking-wider transition-colors flex items-center justify-center gap-2 mx-auto">
            <i className="fas fa-chevron-left" /> Kembali ke Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
