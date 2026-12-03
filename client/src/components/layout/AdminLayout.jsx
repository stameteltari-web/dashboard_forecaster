import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import MainShell from './MainShell';

export default function AdminLayout() {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();
  const isFullWidthSchedule = location.pathname.startsWith('/admin/schedules') || location.pathname.startsWith('/admin/infographics');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F5F8]">
        <div className="flex flex-col items-center gap-4 text-[#1A499A]">
          <i className="fas fa-circle-notch fa-spin text-4xl"></i>
          <span className="text-xs font-black tracking-widest uppercase text-[#182168]">
            Memuat Sesi...
          </span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const userRoles = Array.isArray(user?.roles) && user.roles.length > 0
    ? user.roles
    : (user?.role ? [user.role] : []);
  const hasAdminAccess = userRoles.includes('admin') || userRoles.includes('superadmin');

  if (!hasAdminAccess) {
    return <Navigate to="/" replace />;
  }

  return (
    <MainShell showFab={false}>
      <div className={isFullWidthSchedule ? 'p-2 sm:p-3 w-full' : 'p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto'}>
        <Outlet />
      </div>
    </MainShell>
  );
}
