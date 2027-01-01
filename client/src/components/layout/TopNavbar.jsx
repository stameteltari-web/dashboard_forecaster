import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Menu,
  Bell,
  BellRing,
  ChevronDown,
  Shield,
  LogOut,
  LogIn,
  UserCircle,
  Sun,
  Moon,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useApp } from '@/context/AppContext';
import { ADMIN_HOME_NAV, getActiveRouteMeta } from './navConfig';
import { SegmentedTabs } from '@/components/form';
import { useDashboardMode } from '@/context/DashboardModeContext';
import { useDisplayPreferences } from '@/hooks/useDisplayPreferences';
import { useSwapInbox } from '@/hooks/useSwapInbox';
import { DASHBOARD_MODES, MODE_LABEL } from '@/utils/dashboardMode';
import { nameOf, roleLabelOf } from '@/utils/userRole';
import AlarmSoundModal from '../alarm/AlarmSoundModal';
import SupergraphicPattern from '../shared/SupergraphicPattern';

export default function TopNavbar({ onOpenMobileMenu }) {
  const location = useLocation();
  const { user, logout } = useAuth();
  const { setLoading } = useApp();

  const [time, setTime] = useState(() => new Date());
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isAlarmSoundOpen, setIsAlarmSoundOpen] = useState(false);
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [tickerCount, setTickerCount] = useState(0);

  const { fontSize: baseSize, dark: isDarkMode, changeSize, resetSize, toggleDark } = useDisplayPreferences();
  const { mode, setMode } = useDashboardMode();
  const swapInbox = useSwapInbox();

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/ticker')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (active && Array.isArray(data)) setTickerCount(data.length);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const utcStr = time.toLocaleTimeString('en-GB', {
    timeZone: 'UTC',
    hour12: false,
  });
  const witaStr = time.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Makassar',
    hour12: false,
  });
  const witaHour = parseInt(
    time.toLocaleTimeString('en-GB', {
      timeZone: 'Asia/Makassar',
      hour: '2-digit',
      hour12: false,
    }),
    10
  );
  const activeShift = witaHour >= 7 && witaHour < 19 ? 'Shift Pagi' : 'Shift Malam';

  const routeMeta = getActiveRouteMeta(location.pathname);
  // Judul halaman admin sudah tampil di isi halaman (AdminPageHeader); bar atas cukup menyebut kelompoknya.
  const activeMeta = location.pathname.startsWith('/admin')
    ? { label: ADMIN_HOME_NAV.label, subtitle: routeMeta.group || ADMIN_HOME_NAV.subtitle }
    : routeMeta;
  const userRoles = Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : [user?.role];
  const isAdminOrSuper = userRoles.includes('admin') || userRoles.includes('superadmin');
  const isDashboard = location.pathname === '/';
  const displayName = nameOf(user) || 'Petugas Jaga';
  const roleLabel = roleLabelOf(user);

  return (
    <header className="relative h-16 bg-white border-b border-[#E6E7E8] px-3 sm:px-4 flex items-center justify-between shrink-0 z-30 shadow-xs overflow-visible">
      {/* Subtle geometric supergraphic accent at far right corner */}
      <SupergraphicPattern
        position="top-right"
        size="xs"
        variant="light"
        opacity={0.04}
      />

      {/* Left: Mobile Drawer Trigger + Active Page Title */}
      <div className="relative z-10 flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden w-9 h-9 rounded-xl bg-[#E6E7E8]/70 hover:bg-[#E6E7E8] text-[#182168] flex items-center justify-center transition-colors shrink-0"
          aria-label="Buka Menu"
        >
          <Menu size={20} />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-block w-1.5 h-5 rounded-full bg-[#1A499A]" />
            <h1 className="text-base sm:text-lg font-black text-[#182168] tracking-tight truncate">
              {activeMeta.label}
            </h1>
          </div>
          <p className="text-[15px] text-slate-500 font-medium truncate hidden sm:block pl-3.5">
            {activeMeta.subtitle}
          </p>
        </div>
      </div>

      {/* Right: Operational Clocks (hidden on Dashboard), Concise Status/Notification, Officer Profile */}
      <div className="relative z-10 flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Operational UTC & WITA Clocks */}
        {!isDashboard && (
          <div className="hidden md:flex items-center gap-3 bg-[#E6E7E8]/50 border border-[#E6E7E8] rounded-xl px-3 py-1.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                UTC
              </span>
              <span className="text-xs font-bold font-mono text-[#182168]">
                {utcStr}
              </span>
            </div>
            <span className="w-px h-4 bg-slate-300" />
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-black text-[#1A499A] uppercase tracking-wider">
                WITA
              </span>
              <span className="text-xs font-bold font-mono text-[#1A499A]">
                {witaStr}
              </span>
            </div>
          </div>
        )}

        {/* Concise Operational Status & Notification */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsStatusOpen((prev) => !prev);
              setIsProfileOpen(false);
            }}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-[#E6E7E8] bg-white hover:bg-slate-50 transition-colors"
            title="Status Operasional & Notifikasi"
          >
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#60A945]">
              <span className="w-2 h-2 rounded-full bg-[#8DC341] animate-pulse" />
              Operasional
            </span>
            <span className="relative flex items-center justify-center text-[#182168]">
              <Bell size={17} />
              {tickerCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#DD101A] text-white text-[10px] font-black flex items-center justify-center">
                  {tickerCount}
                </span>
              )}
            </span>
          </button>

          {isStatusOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsStatusOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-[#E6E7E8] p-4 z-50 animate-drop-in origin-top-right">
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Status Stasiun
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#8DC341]/15 text-[#60A945] text-[10px] font-black">
                    NORMAL
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Shift Aktif</span>
                    <span className="font-bold text-[#182168]">{activeShift}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Waktu UTC</span>
                    <span className="font-mono font-bold text-slate-700">{utcStr}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Waktu WITA</span>
                    <span className="font-mono font-bold text-[#1A499A]">{witaStr}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Info Ticker Aktif</span>
                    <span className="font-bold text-[#182168]">{tickerCount} pesan</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Officer Profile Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setIsProfileOpen((prev) => !prev);
              setIsStatusOpen(false);
            }}
            className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-xl border border-[#E6E7E8] bg-white hover:bg-slate-50 transition-colors"
          >
            <div className="w-8 h-8 rounded-lg bg-[#182168] text-white font-black text-xs flex items-center justify-center shadow-xs overflow-hidden">
              {user?.avatar_path ? (
                <img src={user.avatar_path} alt={displayName} className="w-full h-full object-cover" />
              ) : (
                displayName.charAt(0).toUpperCase()
              )}
            </div>
            <div className="text-left hidden sm:block">
              <p className="text-xs font-bold text-[#182168] leading-none truncate max-w-[110px]">
                {displayName}
              </p>
              <p className="text-[10px] font-bold text-[#4D99D3] uppercase tracking-wider mt-0.5">
                {roleLabel}
              </p>
            </div>
            <ChevronDown
              size={14}
              className={`text-slate-400 transition-transform ${
                isProfileOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isProfileOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsProfileOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-2xl border border-[#E6E7E8] p-4 z-50 animate-drop-in origin-top-right">
                <div className="pb-3 mb-3 border-b border-slate-100">
                  <p className="text-xs font-black text-[#182168] uppercase truncate">
                    {displayName}
                  </p>
                  <p className="text-[10px] font-bold text-[#4D99D3] uppercase tracking-wider mt-0.5">
                    {roleLabel}
                  </p>
                </div>

                {user && (
                  <div className="space-y-2 pb-3 mb-3 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-700">Dashboard</span>
                    <SegmentedTabs size="sm" fullWidth value={mode} onChange={setMode} items={DASHBOARD_MODES.map((id) => ({ id, label: MODE_LABEL[id] }))} />
                  </div>
                )}

                {/* Display preferences (Font size & Dark mode) */}
                <div className="space-y-3 pb-3 mb-3 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Ukuran Font
                    </span>
                    <span className="text-[10px] font-black text-[#1A499A] bg-[#4D99D3]/15 px-2 py-0.5 rounded-full">
                      {baseSize}px
                    </span>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => changeSize(-1)}
                      className="flex-1 h-8 rounded-lg bg-slate-100 hover:bg-[#1A499A] hover:text-white text-slate-600 flex items-center justify-center transition-colors"
                      title="Perkecil Font"
                    >
                      <Minus size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={resetSize}
                      className="flex-1 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-black uppercase flex items-center justify-center gap-1 transition-colors"
                    >
                      <RotateCcw size={11} /> Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => changeSize(1)}
                      className="flex-1 h-8 rounded-lg bg-slate-100 hover:bg-[#1A499A] hover:text-white text-slate-600 flex items-center justify-center transition-colors"
                      title="Perbesar Font"
                    >
                      <Plus size={13} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-2">
                      {isDarkMode ? (
                        <Moon size={14} className="text-[#4D99D3]" />
                      ) : (
                        <Sun size={14} className="text-[#FAC016]" />
                      )}
                      Mode Gelap
                    </span>
                    <button
                      type="button"
                      onClick={toggleDark}
                      className={`w-11 h-6 rounded-full transition-colors relative ${
                        isDarkMode ? 'bg-[#1A499A]' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${
                          isDarkMode ? 'left-6' : 'left-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Auth Actions */}
                <div className="space-y-1">
                  {user ? (
                    <>
                      {isAdminOrSuper && (
                        <Link
                          to="/admin"
                          onClick={() => setIsProfileOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#182168] hover:bg-[#4D99D3]/10 transition-colors"
                        >
                          <Shield size={15} className="text-[#1A499A]" />
                          Panel Admin
                        </Link>
                      )}
                      <Link
                        to={swapInbox ? '/profile?tab=tukar' : '/profile'}
                        onClick={() => setIsProfileOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#182168] hover:bg-[#8DC341]/15 transition-colors"
                      >
                        <UserCircle size={15} className="text-[#60A945]" />
                        Profil Saya
                        {swapInbox > 0 && <span className="ml-auto rounded-full bg-[#DD101A] px-2 py-0.5 font-semibold text-white">{swapInbox} tukar dinas</span>}
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileOpen(false);
                          setIsAlarmSoundOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#182168] hover:bg-[#FAC016]/20 transition-colors"
                      >
                        <BellRing size={15} className="text-[#1A499A]" />
                        Bunyi Alarm
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsProfileOpen(false);
                          setLoading(true);
                          logout().finally(() => setLoading(false));
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#DD101A] hover:bg-[#DD101A]/10 transition-colors"
                      >
                        <LogOut size={15} />
                        Logout
                      </button>
                    </>
                  ) : (
                    <Link
                      to="/forecaster-login"
                      onClick={() => setIsProfileOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#182168] hover:bg-[#8DC341]/15 transition-colors"
                    >
                      <LogIn size={15} className="text-[#1A499A]" />
                      Login Petugas
                    </Link>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {isAlarmSoundOpen && user && <AlarmSoundModal userId={user.id} onClose={() => setIsAlarmSoundOpen(false)} />}
    </header>
  );
}
