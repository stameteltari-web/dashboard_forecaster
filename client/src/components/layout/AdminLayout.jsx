import React from 'react';
import { Navigate, Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function AdminLayout() {
  const { isAuthenticated, loading, logout, user } = useAuth();
  const location = useLocation();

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
    { id: 'history', icon: 'fa-history', label: 'Hapus History', path: '/admin/history' },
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
            <p className="text-[10px] text-blue-300 font-bold uppercase tracking-widest mb-1">Login Sebagai</p>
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
      <main className="flex-1 flex flex-col min-h-screen relative overflow-x-hidden overflow-y-auto">
        <header className="bg-white px-8 py-5 border-b border-slate-100 flex items-center justify-between sticky top-0 z-10 shadow-sm/50">
           <h1 className="text-xl font-black text-slate-800 tracking-tight">
             {menuItems.find(m => m.path === location.pathname)?.label || 'Pengaturan Admin'}
           </h1>
        </header>

        <div className="p-8">
           <Outlet />
        </div>
      </main>
    </div>
  );
}
