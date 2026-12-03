import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import SupergraphicPattern from '../components/shared/SupergraphicPattern';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await login(username, password);
      navigate('/admin');
    } catch (err) {
      setError(err.message || 'Login gagal, periksa username dan password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#182168] flex items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative BMKG Glow & Supergraphic */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-[#1A499A]/40 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-[-20%] right-[-10%] w-[40%] h-[40%] bg-[#4D99D3]/25 blur-[100px] rounded-full pointer-events-none" />
      <SupergraphicPattern position="bottom-right" size="lg" variant="dark" opacity={0.07} />
      <SupergraphicPattern position="top-left" size="md" variant="dark" opacity={0.05} />

      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-8 relative z-10 animate-fade-in-up overflow-hidden border border-[#E6E7E8]">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#182168] via-[#4D99D3] to-[#FAC016]" />
        <SupergraphicPattern position="top-right" size="sm" variant="light" opacity={0.04} />

        <div className="text-center mb-8 relative z-10">
          <div className="w-16 h-16 bg-[#182168]/5 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-[#4D99D3]/30 shadow-sm">
            <i className="fas fa-user-shield text-2xl text-[#1A499A]"></i>
          </div>
          <h2 className="text-2xl font-black text-[#182168] tracking-tighter uppercase">Admin Panel</h2>
          <p className="text-xs text-slate-500 mt-1 font-medium">Portal Forecaster BMKG El Tari</p>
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
            <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1.5 pl-1">Username</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                <i className="fas fa-user"></i>
              </span>
              <input
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-[#E6E7E8] rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#4D99D3]/30 focus:border-[#1A499A] transition-all placeholder:font-normal placeholder:text-slate-400/70"
                placeholder="Masukkan username"
                required
              />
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
                className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-[#E6E7E8] rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#4D99D3]/30 focus:border-[#1A499A] transition-all placeholder:font-normal placeholder:text-slate-400/70"
                placeholder="Masukkan password"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-[#182168] hover:bg-[#1A499A] text-white font-black uppercase tracking-wider text-xs py-4 rounded-xl shadow-lg transition-all active:scale-[0.98] mt-2 relative overflow-hidden group disabled:opacity-70"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <i className="fas fa-spinner fa-spin" /> Sedang login...
              </span>
            ) : (
              <span className="flex items-center justify-center gap-2">
                Masuk ke Sistem <i className="fas fa-arrow-right transition-transform group-hover:translate-x-1" />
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
