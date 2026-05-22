import React, { useState, useEffect } from 'react';
import { Zap, Bell, Settings, LogOut, Shield, User, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import Ticker from './Ticker';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { setLoading } = useApp();

  const [baseSize, setBaseSize] = useState(() => {
    return parseInt(localStorage.getItem('global_font_size') || '15');
  });

  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem('theme') === 'dark';
  });
  
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  useEffect(() => {
    document.documentElement.style.setProperty('--base-font-size', `${baseSize}px`);
    localStorage.setItem('global_font_size', baseSize.toString());
  }, [baseSize]);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  const changeSize = (delta) => {
    setBaseSize(prev => Math.min(Math.max(prev + delta, 12), 20));
  };

  return (
    <>
      <Ticker />

      <nav className="bg-[#002d5e] text-white p-4 shadow-lg sticky top-0 z-[100] border-b border-white/10">
        <div className="container mx-auto flex justify-between items-center px-4">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-blue-900 shadow-inner group overflow-hidden shrink-0">
               <Zap size={24} className="group-hover:scale-110 transition-transform text-amber-500 fill-amber-500" />
            </div>
            <div>
              <h1 className="font-black text-lg leading-none uppercase tracking-tighter">Portal Forecaster v2.0</h1>
              <p className="text-[10px] text-blue-200 uppercase font-bold tracking-widest mt-0.5 opacity-80">BMKG El Tari - Digital Observatory</p>
            </div>
          </div>
          
          <div className="flex items-center gap-3 relative">
            <div className="flex items-center gap-2">
              <button className="p-2.5 hover:bg-white/10 rounded-xl transition-all relative text-blue-100 bg-white/5 border border-white/5">
                <Bell size={20} />
              </button>
              <button 
                onClick={() => setIsSettingsOpen(!isSettingsOpen)}
                className={`p-2.5 rounded-xl transition-all border ${
                  isSettingsOpen ? 'bg-white text-[#002d5e] border-white' : 'text-blue-100 border-white/5 bg-white/5 hover:bg-white/10'
                }`}
                title="Pengaturan Sistem"
              >
                <Settings size={20} className={isSettingsOpen ? 'animate-spin-slow' : 'hover:rotate-45 transition-transform'} />
              </button>
            </div>

            <div className="relative">
              <button 
                onClick={() => setIsProfileOpen(!isProfileOpen)}
                className="flex items-center gap-3 bg-white/5 p-1.5 pr-4 rounded-2xl border border-white/10 ml-2 hover:bg-white/10 transition-all active:scale-95"
              >
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center font-black text-sm shadow-lg text-white">
                  {user?.name?.[0] || user?.username?.[0] || 'U'}
                </div>
                <div className="text-left hidden lg:block">
                  <p className="text-[10px] font-black leading-none uppercase text-white truncate max-w-[100px]">{user?.name || user?.username || 'Petugas Jaga'}</p>
                  <p className="text-[8px] text-blue-300 font-bold uppercase tracking-tighter mt-1">{user?.role?.toUpperCase() || 'FORECASTER'}</p>
                </div>
                <ChevronDown size={14} className={`text-blue-200 transition-transform ${isProfileOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Profile Dropdown */}
              {isProfileOpen && (
                <>
                  <div className="fixed inset-0 z-40 outline-none" onClick={() => setIsProfileOpen(false)}></div>
                  <div className="absolute top-16 right-0 w-56 bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 py-3 z-50 animate-drop-in origin-top-right text-slate-900">
                    <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-700 lg:hidden">
                       <p className="text-[10px] font-black uppercase text-slate-800 dark:text-slate-100">{user?.name || user?.username}</p>
                       <p className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">{user?.role}</p>
                    </div>

                    <div className="px-2 space-y-1">
                      {user ? (
                        <>
                          {user.role === 'admin' && (
                            <Link 
                              to="/admin/users" 
                              onClick={() => setIsProfileOpen(false)}
                              className="flex items-center gap-3 px-4 py-2.5 text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-blue-900/40 rounded-xl transition-all group"
                            >
                              <Shield size={16} className="text-blue-500 group-hover:scale-110 transition-transform" /> Control Panel
                            </Link>
                          )}

                          <div className="h-px bg-slate-100 dark:bg-slate-700 my-2 mx-2"></div>

                          <button 
                            onClick={() => {
                              setIsProfileOpen(false);
                              setLoading(true);
                              logout().finally(() => setLoading(false));
                            }}
                            className="w-full flex items-center gap-3 px-4 py-2.5 text-[10px] font-black uppercase tracking-[0.2em] text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition-all group"
                          >
                            <LogOut size={16} className="group-hover:translate-x-1 transition-transform" /> Logout
                          </button>
                        </>
                      ) : (
                        <Link 
                          to="/login" 
                          onClick={() => setIsProfileOpen(false)}
                          className="flex items-center gap-3 px-4 py-2.5 text-[10px] font-black uppercase tracking-widest text-[#002d5e] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/40 rounded-xl transition-all group"
                        >
                          <Shield size={16} className="text-blue-500 group-hover:scale-110 transition-transform" /> Login Admin
                        </Link>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Settings Dropdown */}
            {isSettingsOpen && (
              <>
                <div 
                  className="fixed inset-0 z-40 outline-none" 
                  onClick={() => setIsSettingsOpen(false)}
                ></div>
                <div className="absolute top-16 right-0 w-64 bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-5 z-50 animate-fade-in origin-top-right text-slate-900">
                  <h3 className="text-[0.625rem] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500 mb-4">Display Settings</h3>
                  
                  {/* Font Size Control */}
                  <div className="mb-6">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Ukuran Font</span>
                      <span className="text-[0.625rem] font-black text-blue-600 bg-blue-50 dark:bg-blue-900/40 px-2 py-0.5 rounded-full">{baseSize}px</span>
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => changeSize(-1)}
                        className="flex-1 h-9 bg-slate-100 dark:bg-slate-700 hover:bg-blue-600 hover:text-white rounded-lg transition-all border border-slate-200 dark:border-slate-600 flex items-center justify-center text-slate-600"
                      >
                        <i className="fas fa-minus text-xs"></i>
                      </button>
                      <button 
                        onClick={() => setBaseSize(15)}
                        className="flex-1 h-9 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-lg text-[10px] font-black tracking-tighter uppercase text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-600"
                      >
                        Reset
                      </button>
                      <button 
                        onClick={() => changeSize(1)}
                        className="flex-1 h-9 bg-slate-100 dark:bg-slate-700 hover:bg-blue-600 hover:text-white rounded-lg transition-all border border-slate-200 dark:border-slate-600 flex items-center justify-center text-slate-600"
                      >
                        <i className="fas fa-plus text-xs"></i>
                      </button>
                    </div>
                  </div>

                  {/* Dark Mode Toggle */}
                  <div className="flex items-center justify-between pt-4 border-t border-slate-100 dark:border-slate-700">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400 text-xs">
                        <i className={`fas ${isDarkMode ? 'fa-moon' : 'fa-sun'}`}></i>
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Dark View</p>
                        <p className="text-[9px] text-slate-400 uppercase font-black tracking-tight">{isDarkMode ? 'Aktif' : 'Nonaktif'}</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setIsDarkMode(!isDarkMode)}
                      className={`w-12 h-6 rounded-full transition-all relative ${
                        isDarkMode ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
                      }`}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-md transition-all ${
                        isDarkMode ? 'left-7' : 'left-1'
                      }`}></div>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </nav>
    </>
  );
}
