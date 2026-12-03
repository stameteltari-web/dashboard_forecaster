import React, { useState, useEffect } from 'react';
import Sidebar from './Sidebar';
import TopNavbar from './TopNavbar';
import Ticker from './Ticker';
import FAB from './FAB';
import { useAuth } from '@/context/AuthContext';

const SIDEBAR_STORAGE_KEY = 'bmkg_sidebar_collapsed';

export default function MainShell({ children, showFab = true }) {
  const { isAuthenticated } = useAuth();
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // Ignore storage error
    }
  }, [collapsed]);

  return (
    <div className="flex h-screen w-full bg-[#F3F5F8] text-slate-800 font-sans overflow-hidden">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <Ticker />
        <TopNavbar onOpenMobileMenu={() => setMobileOpen(true)} />
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {children}
        </div>
      </div>

      {showFab && isAuthenticated && <FAB />}
    </div>
  );
}
