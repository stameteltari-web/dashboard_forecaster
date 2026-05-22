import React, { useState, useEffect } from 'react';
import { Navigate, Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function AdminLayout() {
  const { isAuthenticated, loading, logout, user } = useAuth();
  const location = useLocation();
  const [baseSize, setBaseSize] = useState(() => {
    return parseInt(localStorage.getItem('global_font_size') || '15');
  });
  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem('theme') === 'dark';
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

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

  const resetSize = () => setBaseSize(15);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-4 text-blue-500">
          <i className="fas fa-circle-notch fa-spin text-4xl"></i>
          <span className="text-xs font-black tracking-widest uppercase text-slate-400">Memuat Sesi...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const menuItems = [
    { id: 'dashboard', icon: 'fa-home', label: 'Kembali (Dashboard)', path: '/' },
    { id: 'users', icon: 'fa-user-shield', label: 'Admin Users', path: '/admin/users' },
    { id: 'forecasters', icon: 'fa-users', label: 'Data Forecaster', path: '/admin/forecasters' },
    { id: 'sop', icon: 'fa-tasks', label: 'Konfigurasi SOP', path: '/admin/sop' },
    { id: 'templates', icon: 'fa-file-alt', label: 'Templates Narasi', path: '/admin/templates' },
    { id: 'webhooks', icon: 'fa-link', label: 'Manage Webhooks', path: '/admin/webhooks' },
    { id: 'assets', icon: 'fa-images', label: 'Atmosfer Assets', path: '/admin/assets' },
    { id: 'auto-format', icon: 'fa-magic', label: 'Auto Format Rules', path: '/admin/auto-format' },
    { id: 'sosmed', icon: 'fa-sliders-h', label: 'Sosmed Control', path: '/admin/sosmed' },
    { id: 'quick-links', icon: 'fa-external-link-alt', label: 'Quick Access', path: '/admin/quick-links' },
    { id: 'ticker', icon: 'fa-bullhorn', label: 'Manage Ticker', path: '/admin/ticker' },
    { id: 'history', icon: 'fa-history', label: 'Hapus History', path: '/admin/history' },
    { id: 'display', icon: 'fa-tv', label: 'Display Manager', path: '/admin/display' },
  ];

  return (
    <div className="flex min-h-screen bg-slate-50 font-sans">
      {/* Sidebar */}
      <aside className="w-64 bg-[#002d5e] text-white flex flex-col shadow-2xl relative z-20">
        <div className="p-6 border-b border-blue-800/50">
          <h2 className="text-sm font-black uppercase tracking-widest flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center border border-blue-400/30">
              <i className="fas fa-cogs text-blue-300 relative top-px"></i>
            </div>
            Admin Panel
          </h2>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto custom-scrollbar">
          {menuItems.map(item => {
            const isActive = location.pathname === item.path;
            const isDashboard = item.id === 'dashboard';
            
            return (
              <Link
                key={item.id}
                to={item.path}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 text-xs font-bold my-1 ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-md'
                    : isDashboard
                      ? 'text-blue-200 hover:bg-blue-800/40 border border-blue-800/30 mb-6'
                      : 'text-slate-300 hover:bg-blue-800/50 hover:text-white'
                }`}
              >
                <i className={`fas ${item.icon} w-5 text-center ${isActive ? 'text-white' : 'text-blue-400'}`}></i>
                <span className="tracking-wide">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-blue-800/50">
          <div className="bg-blue-900/50 rounded-xl p-4 border border-blue-800/30 mb-3">
            <p className="text-[0.625rem] text-blue-300 font-bold uppercase tracking-widest mb-1">Login Sebagai</p>
            <p className="text-xs text-white font-black flex items-center gap-2">
              <i className="fas fa-user-circle text-blue-400"></i> {user?.username}
            </p>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white rounded-xl transition-all text-xs font-black uppercase tracking-widest"
          >
            <i className="fas fa-sign-out-alt"></i> Logout
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main 
        className="flex-1 flex flex-col min-h-screen relative overflow-x-hidden overflow-y-auto"
      >
        <header className="bg-white px-8 py-5 border-b border-slate-100 flex items-center justify-between sticky top-0 z-30 shadow-sm/50">
           <div className="flex items-center gap-4">
             <h1 className="text-xl font-black text-slate-800 tracking-tight">
               {menuItems.find(m => m.path === location.pathname)?.label || 'Pengaturan Admin'}
             </h1>
           </div>

           {/* Font & Display Settings (Synced with Navbar) */}
           <div className="relative">
             <button 
               onClick={() => setIsSettingsOpen(!isSettingsOpen)}
               className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all border ${
                 isSettingsOpen ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
               }`}
             >
               <i className={`fas fa-cog ${isSettingsOpen ? 'animate-spin-slow' : ''}`}></i>
             </button>

             {isSettingsOpen && (
               <>
                 <div className="fixed inset-0 z-40" onClick={() => setIsSettingsOpen(false)}></div>
                 <div className="absolute top-12 right-0 w-64 bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-5 z-50 animate-drop-in origin-top-right">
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
                          className="flex-1 h-9 bg-slate-100 dark:bg-slate-700 hover:bg-blue-600 hover:text-white rounded-lg transition-all border border-slate-200 dark:border-slate-600 flex items-center justify-center"
                        >
                          <i className="fas fa-minus text-xs"></i>
                        </button>
                        <button 
                          onClick={resetSize}
                          className="flex-1 h-9 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-lg text-[10px] font-black tracking-tighter uppercase text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-600"
                        >
                          Reset
                        </button>
                        <button 
                          onClick={() => changeSize(1)}
                          className="flex-1 h-9 bg-slate-100 dark:bg-slate-700 hover:bg-blue-600 hover:text-white rounded-lg transition-all border border-slate-200 dark:border-slate-600 flex items-center justify-center"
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
        </header>

        <div className="p-8">
           <Outlet />
        </div>
      </main>
    </div>
  );
}
