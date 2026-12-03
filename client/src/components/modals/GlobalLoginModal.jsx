import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';

export default function GlobalLoginModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const { login } = useAuth();

  useEffect(() => {
    const handleUnauthorized = () => {
      setIsOpen(true);
      setError('');
    };

    window.addEventListener('unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('unauthorized', handleUnauthorized);
    };
  }, []);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await login(username, password);
      setIsOpen(false);
      setPassword(''); // Clear password on success
    } catch (err) {
      setError(err.message || 'Login gagal, periksa username dan password.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[50000] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-8 relative animate-fade-in-up">
        
        <button 
          onClick={() => setIsOpen(false)}
          className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-full w-8 h-8 flex items-center justify-center transition-colors"
        >
          <i className="fas fa-times"></i>
        </button>

        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-[#182168]/5 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-[#4D99D3]/30 shadow-sm">
            <i className="fas fa-user-shield text-2xl text-[#1A499A]"></i>
          </div>
          <h2 className="text-2xl font-black text-[#182168] tracking-tighter uppercase">Login Diperlukan</h2>
          <p className="text-xs text-slate-500 mt-1 font-medium">Silakan login untuk menyimpan dan melanjutkan pekerjaan Anda.</p>
        </div>

        {error && (
          <div className="bg-[#DD101A]/10 border-l-4 border-[#DD101A] p-4 mb-6 rounded-r-xl">
            <p className="text-xs font-bold text-[#DD101A] flex items-center gap-2">
              <i className="fas fa-exclamation-circle" /> {error}
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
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
                className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:font-normal placeholder:text-slate-400/70"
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
                className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all placeholder:font-normal placeholder:text-slate-400/70"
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
      </div>
    </div>
  );
}
