import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  ChevronRight,
  ArrowLeft,
  X,
  UserCircle,
  LogOut,
  LogIn,
  Layers,
  Grid,
  Database,
  Wrench,
} from 'lucide-react';
import {
  DASHBOARD_NAV,
  PERFORMA_NAV,
  BMKGSATU_NAV,
  TUTORIAL_NAV,
  MAIN_PRODUCTS,
  DATABASE_NAV,
  TOOLS_NAV,
  OTHER_PRODUCTS,
  ADMIN_HOME_NAV,
  ADMIN_SUMMARY_NAV,
  ADMIN_NAV_GROUPS,
} from './navConfig';
import { useAuth } from '../../context/AuthContext';
import SupergraphicPattern from '../shared/SupergraphicPattern';

function FloatingTooltip({ targetRect, label }) {
  if (!targetRect || !label) return null;
  return (
    <div
      className="fixed z-[300] pointer-events-none px-3 py-1.5 rounded-lg bg-[#182168] text-white text-xs font-semibold shadow-xl border border-[#4D99D3]/40 whitespace-nowrap -translate-y-1/2"
      style={{
        top: targetRect.top + targetRect.height / 2,
        left: targetRect.right + 10,
      }}
    >
      {label}
    </div>
  );
}

function FloatingFlyoutMenu({
  targetRect,
  title,
  items,
  onMouseEnter,
  onMouseLeave,
  onItemClick,
}) {
  if (!targetRect || !items?.length) return null;
  const maxTop = typeof window !== 'undefined' ? window.innerHeight - 340 : 400;
  const computedTop = Math.max(16, Math.min(targetRect.top, maxTop));

  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="fixed z-[310] pl-2"
      style={{
        top: computedTop,
        left: targetRect.right,
      }}
    >
      <div className="w-64 bg-[#182168] text-white rounded-2xl shadow-2xl border border-[#4D99D3]/40 p-2.5 space-y-1 max-h-[320px] overflow-y-auto custom-scrollbar">
        <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-[#4D99D3] border-b border-white/10 mb-1">
          {title}
        </div>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={onItemClick}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs transition-all ${
                  isActive
                    ? 'bg-[#1A499A] text-white font-bold ring-1 ring-[#4D99D3]/40'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white font-medium'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    size={15}
                    className={`shrink-0 ${isActive ? 'text-[#FAC016]' : 'text-[#4D99D3]'}`}
                  />
                  <span className="truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </div>
  );
}

export default function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuth();
  const isAdminRoute = location.pathname.startsWith('/admin');
  const isDatabaseRoute = DATABASE_NAV.some((p) => p.path === location.pathname);
  const isToolsRoute = TOOLS_NAV.some((p) => p.path === location.pathname);
  const isOtherProductRoute = OTHER_PRODUCTS.some((p) => p.path === location.pathname);

  const [mainOpen, setMainOpen] = useState(true);
  const [databaseOpen, setDatabaseOpen] = useState(true);
  const [toolsOpen, setToolsOpen] = useState(true);
  const [otherOpen, setOtherOpen] = useState(isOtherProductRoute);
  const [hoveredTooltip, setHoveredTooltip] = useState(null);
  const [flyout, setFlyout] = useState(null); // { rect, title, items } saat sidebar diciutkan
  const flyoutTimerRef = useRef(null);

  const userRoles = Array.isArray(user?.roles) && user.roles.length > 0
    ? user.roles
    : (user?.role ? [user.role] : []);
  const isAdminOrSuper = userRoles.includes('admin') || userRoles.includes('superadmin');
  // Di /admin/* sidebar hanya berisi menu admin; menu produk diganti tautan kembali ke portal.
  const adminMode = isAdminRoute && isAdminOrSuper;
  const adminGroups = ADMIN_NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.hidden && (!i.superadminOnly || userRoles.includes('superadmin'))),
  }));

  useEffect(() => {
    if (isOtherProductRoute) setOtherOpen(true);
  }, [isOtherProductRoute]);

  useEffect(() => {
    if (isDatabaseRoute) setDatabaseOpen(true);
  }, [isDatabaseRoute]);

  const handleMouseEnter = (e, label) => {
    if (!collapsed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTooltip({ rect, label });
  };

  const handleMouseLeave = () => {
    setHoveredTooltip(null);
  };

  const openFlyout = (e, title, items) => {
    if (!collapsed) return;
    if (flyoutTimerRef.current) clearTimeout(flyoutTimerRef.current);
    setHoveredTooltip(null);
    setFlyout({ rect: e.currentTarget.getBoundingClientRect(), title, items });
  };

  const scheduleCloseFlyout = () => {
    if (flyoutTimerRef.current) clearTimeout(flyoutTimerRef.current);
    flyoutTimerRef.current = setTimeout(() => {
      setFlyout(null);
    }, 150);
  };

  const cancelCloseFlyout = () => {
    if (flyoutTimerRef.current) clearTimeout(flyoutTimerRef.current);
  };

  const renderNavLink = (item, compact = false) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.path}
        to={item.path}
        end={item.exact}
        onClick={() => {
          setHoveredTooltip(null);
          setFlyout(null);
          if (mobileOpen) onCloseMobile();
        }}
        onMouseEnter={(e) => handleMouseEnter(e, item.label)}
        onMouseLeave={handleMouseLeave}
        aria-label={item.label}
        className={({ isActive }) =>
          `group relative flex items-center transition-all duration-200 rounded-xl ${
            collapsed
              ? 'justify-center mx-2.5 h-11 px-0'
              : `gap-3 mx-3 ${adminMode ? 'px-3 py-1.5' : compact ? 'px-3 py-2' : 'px-3.5 py-2.5'}`
          } ${
            isActive
              ? 'bg-[#1A499A] text-white shadow-md shadow-black/20 ring-1 ring-[#4D99D3]/40'
              : 'text-slate-300 hover:bg-white/10 hover:text-white'
          }`
        }
      >
        {({ isActive }) => (
          <>
            {isActive && (
              <span
                className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#FAC016]"
                aria-hidden="true"
              />
            )}
            <Icon
              size={compact ? 17 : 19}
              className={`shrink-0 transition-colors ${
                isActive
                  ? 'text-[#FAC016]'
                  : 'text-[#4D99D3] group-hover:text-white'
              }`}
            />
            {!collapsed && (
              <span
                className={`truncate ${
                  compact ? 'text-xs' : 'text-[14px]'
                } ${isActive ? 'font-bold text-white' : 'font-medium'}`}
              >
                {item.label}
              </span>
            )}
          </>
        )}
      </NavLink>
    );
  };

  const sidebarBody = (
    <aside
      className={`relative flex flex-col h-full bg-[#182168] text-white border-r border-[#1A499A]/50 shadow-2xl transition-all duration-300 ease-in-out overflow-hidden ${
        collapsed ? 'w-[76px]' : 'w-[264px]'
      }`}
    >
      <SupergraphicPattern
        position="bottom-right"
        size={collapsed ? 'sm' : 'md'}
        variant="dark"
        opacity={0.07}
      />

      {/* Brand & Collapse Header */}
      <div
        className={`relative z-10 h-16 flex items-center border-b border-white/10 shrink-0 ${
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#EDEDED] p-1 flex items-center justify-center shadow-md shrink-0 ring-2 ring-[#4D99D3]/30">
            <img
              src="/bmkg-logo.png"
              alt="Logo BMKG"
              className="w-full h-full object-contain"
            />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="font-black text-sm tracking-tight text-white leading-none">
                BMKG EL TARI
              </div>
              <div className="text-[10px] font-bold text-[#4D99D3] uppercase tracking-widest mt-1 truncate">
                Portal Forecaster
              </div>
            </div>
          )}
        </div>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Minimize Sidebar"
            className="hidden lg:flex w-8 h-8 items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <PanelLeftClose size={18} />
          </button>
        )}

        <button
          type="button"
          onClick={onCloseMobile}
          title="Tutup Menu"
          className="lg:hidden flex w-8 h-8 items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors shrink-0"
        >
          <X size={18} />
        </button>
      </div>

      {/* Expand toggle strip when collapsed */}
      {collapsed && (
        <div className="hidden lg:flex justify-center py-2.5 border-b border-white/10 relative z-10">
          <button
            type="button"
            onClick={onToggleCollapse}
            onMouseEnter={(e) => handleMouseEnter(e, 'Perluas Sidebar')}
            onMouseLeave={handleMouseLeave}
            title="Perluas Sidebar"
            className="w-10 h-9 flex items-center justify-center rounded-xl text-[#4D99D3] hover:text-white hover:bg-white/10 transition-colors"
          >
            <PanelLeftOpen size={18} />
          </button>
        </div>
      )}

      {/* Navigation */}
      <nav className="relative z-10 flex-1 overflow-y-auto py-4 space-y-1 custom-scrollbar">
        {/* Dashboard & Performa (Standalone) */}
        {adminMode ? (
          <div className="space-y-0.5">
            {renderNavLink({ path: '/', label: 'Kembali ke Portal', icon: ArrowLeft, exact: true }, true)}
            {renderNavLink(ADMIN_SUMMARY_NAV, true)}
          </div>
        ) : (
          <div className="space-y-1">
            {renderNavLink(DASHBOARD_NAV)}
            {renderNavLink(TUTORIAL_NAV)}
            {isAuthenticated && renderNavLink(PERFORMA_NAV)}
            {isAuthenticated && renderNavLink(BMKGSATU_NAV)}
            {isAdminOrSuper && renderNavLink(ADMIN_HOME_NAV)}
          </div>
        )}

        {/* Authenticated Operational Groups */}
        {isAuthenticated && !adminMode && (
          <>
            {/* Produk Utama */}
            {!collapsed ? (
              <div className="pt-3 mt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setMainOpen((prev) => !prev)}
                  className="w-full px-5 py-2 flex items-center justify-between text-[10px] font-black uppercase tracking-[0.2em] text-[#4D99D3] hover:text-white transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Layers size={13} />
                    Produk Utama
                  </span>
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${
                      mainOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {mainOpen && (
                  <div className="mt-1 space-y-0.5">
                    {MAIN_PRODUCTS.map((item) => renderNavLink(item, true))}
                  </div>
                )}
              </div>
            ) : (
              /* Collapsed: all 6 Produk Utama icons directly on sidebar */
              <div className="pt-2 mt-2 border-t border-white/10 space-y-1">
                {MAIN_PRODUCTS.map((item) => renderNavLink(item, true))}
              </div>
            )}

            {/* Database (Grup Tersendiri) */}
            {!collapsed ? (
              <div className="pt-2 mt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setDatabaseOpen((prev) => !prev)}
                  className="w-full px-5 py-2 flex items-center justify-between text-[10px] font-black uppercase tracking-[0.2em] text-[#4D99D3] hover:text-white transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Database size={13} />
                    Database
                  </span>
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${
                      databaseOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {databaseOpen && (
                  <div className="mt-1 space-y-0.5">
                    {DATABASE_NAV.map((item) => renderNavLink(item, true))}
                  </div>
                )}
              </div>
            ) : (
              <div className="pt-2 mt-2 border-t border-white/10 space-y-1">
                {DATABASE_NAV.map((item) => renderNavLink(item, true))}
              </div>
            )}

            {/* Tools (alat bantu) */}
            {!collapsed ? (
              <div className="pt-2 mt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setToolsOpen((prev) => !prev)}
                  aria-expanded={toolsOpen}
                  className="w-full px-5 py-2 flex items-center justify-between text-[10px] font-black uppercase tracking-[0.2em] text-[#FAC016] hover:text-white transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Wrench size={13} />
                    Tools
                  </span>
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${toolsOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {toolsOpen && (
                  <div className="mt-1 space-y-0.5">
                    {TOOLS_NAV.map((item) => renderNavLink(item, true))}
                  </div>
                )}
              </div>
            ) : (
              <div className="pt-2 mt-2 border-t border-white/10">
                <button
                  type="button"
                  onMouseEnter={(e) => openFlyout(e, 'Tools', TOOLS_NAV)}
                  onMouseLeave={scheduleCloseFlyout}
                  onClick={(e) => openFlyout(e, 'Tools', TOOLS_NAV)}
                  aria-label="Tools"
                  className={`group relative flex items-center justify-center mx-2.5 h-11 w-[calc(100%-20px)] rounded-xl transition-all duration-200 ${
                    isToolsRoute
                      ? 'bg-[#1A499A] text-white shadow-md shadow-black/20 ring-1 ring-[#4D99D3]/40'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {isToolsRoute && (
                    <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#FAC016]" aria-hidden="true" />
                  )}
                  <Wrench size={18} className={`shrink-0 ${isToolsRoute ? 'text-[#FAC016]' : 'text-[#FAC016]/80 group-hover:text-white'}`} />
                  <ChevronRight size={10} className="absolute right-1.5 text-white/50" />
                </button>
              </div>
            )}

            {/* Produk Lainnya */}
            {!collapsed ? (
              <div className="pt-2 mt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setOtherOpen((prev) => !prev)}
                  className="w-full px-5 py-2 flex items-center justify-between text-[10px] font-black uppercase tracking-[0.2em] text-[#8DC341] hover:text-white transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Grid size={13} />
                    Produk Lainnya
                  </span>
                  <ChevronDown
                    size={14}
                    className={`transition-transform duration-200 ${
                      otherOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {otherOpen && (
                  <div className="mt-1 space-y-0.5">
                    {OTHER_PRODUCTS.map((item) => renderNavLink(item, true))}
                  </div>
                )}
              </div>
            ) : (
              /* Collapsed: Produk Lainnya as single icon with hover flyout to the right */
              <div className="pt-2 mt-2 border-t border-white/10">
                <button
                  type="button"
                  onMouseEnter={(e) => openFlyout(e, 'Produk Lainnya', OTHER_PRODUCTS)}
                  onMouseLeave={scheduleCloseFlyout}
                  onClick={(e) => openFlyout(e, 'Produk Lainnya', OTHER_PRODUCTS)}
                  aria-label="Produk Lainnya"
                  className={`group relative flex items-center justify-center mx-2.5 h-11 w-[calc(100%-20px)] rounded-xl transition-all duration-200 ${
                    isOtherProductRoute
                      ? 'bg-[#1A499A] text-white shadow-md shadow-black/20 ring-1 ring-[#4D99D3]/40'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {isOtherProductRoute && (
                    <span
                      className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#8DC341]"
                      aria-hidden="true"
                    />
                  )}
                  <Grid
                    size={18}
                    className={`shrink-0 ${
                      isOtherProductRoute ? 'text-[#8DC341]' : 'text-[#8DC341]/80 group-hover:text-white'
                    }`}
                  />
                  <ChevronRight size={10} className="absolute right-1.5 text-white/50" />
                </button>
              </div>
            )}
          </>
        )}

        {/* Menu panel admin per kelompok */}
        {adminMode && adminGroups.map((group) => (
          <div key={group.title} className="pt-2 mt-2 border-t border-white/10">
            {!collapsed && (
              <div className="px-5 pb-1 font-display text-xs font-semibold text-[#FAC016]">{group.title}</div>
            )}
            <div className="space-y-0.5">{group.items.map((item) => renderNavLink(item, true))}</div>
          </div>
        ))}

        {/* Forecaster Profile & Auth Section */}
        <div className={adminMode ? 'pt-2 mt-2 border-t border-white/10' : 'pt-4 mt-4 border-t border-white/10'}>
          {isAuthenticated && !adminMode && user?.role === 'forecaster' && (
            <>
              {!collapsed ? (
                <div className="px-5 mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-[#8DC341]/90">
                  Akun Saya
                </div>
              ) : (
                <div className="mx-4 mb-2 text-center text-[10px] font-bold text-[#8DC341]/80 uppercase">
                  Me
                </div>
              )}
              <NavLink
                to="/profile"
                onClick={() => { setHoveredTooltip(null); if (mobileOpen) onCloseMobile(); }}
                onMouseEnter={(e) => handleMouseEnter(e, 'Profil Saya')}
                onMouseLeave={handleMouseLeave}
                className={({ isActive }) =>
                  `group relative flex items-center transition-all duration-200 rounded-xl ${
                    collapsed
                      ? 'justify-center mx-2.5 h-11 px-0'
                      : 'gap-3 mx-3 px-3 py-2'
                  } ${
                    isActive
                      ? 'bg-[#1A499A] text-white shadow-md shadow-black/20 ring-1 ring-[#4D99D3]/40'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#8DC341]" aria-hidden="true" />
                    )}
                    <UserCircle
                      size={17}
                      className={`shrink-0 transition-colors ${
                        isActive ? 'text-[#8DC341]' : 'text-[#8DC341]/70 group-hover:text-white'
                      }`}
                    />
                    {!collapsed && (
                      <span className={`truncate text-xs ${isActive ? 'font-bold text-white' : 'font-medium'}`}>
                        Profil Saya
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            </>
          )}

          {/* Logout / Login button */}
          {isAuthenticated ? (
            <button
              type="button"
              onClick={async () => { await logout(); navigate('/'); }}
              onMouseEnter={(e) => handleMouseEnter(e, 'Logout')}
              onMouseLeave={handleMouseLeave}
              className={`group relative flex items-center transition-all duration-200 rounded-xl text-slate-300 hover:bg-red-500/20 hover:text-red-300 mt-1 ${
                collapsed
                  ? 'justify-center mx-2.5 h-11 px-0'
                  : 'gap-3 mx-3 px-3 py-2'
              }`}
            >
              <LogOut size={17} className="shrink-0 text-red-400/70 group-hover:text-red-300" />
              {!collapsed && (
                <span className="truncate text-xs font-medium">Logout</span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/forecaster-login')}
              onMouseEnter={(e) => handleMouseEnter(e, 'Login Forecaster')}
              onMouseLeave={handleMouseLeave}
              className={`group relative flex items-center transition-all duration-200 rounded-xl text-slate-300 hover:bg-[#8DC341]/20 hover:text-[#8DC341] mt-1 ${
                collapsed
                  ? 'justify-center mx-2.5 h-11 px-0'
                  : 'gap-3 mx-3 px-3 py-2'
              }`}
            >
              <LogIn size={17} className="shrink-0 text-[#8DC341]/70 group-hover:text-[#8DC341]" />
              {!collapsed && (
                <span className="truncate text-xs font-medium">Login Forecaster</span>
              )}
            </button>
          )}
        </div>
      </nav>

      {/* Station Status Footer */}
      {!collapsed && (
        <div className="relative z-10 p-3 mx-3 mb-3 rounded-xl bg-white/5 border border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#8DC341] animate-pulse shrink-0" />
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-white leading-tight truncate">
                Stamet Kelas I Eltari
              </p>
              <p className="text-[10px] text-slate-300/80 truncate">
                Kupang • Nusa Tenggara Timur
              </p>
            </div>
          </div>
        </div>
      )}

      {collapsed && hoveredTooltip && (
        <FloatingTooltip
          targetRect={hoveredTooltip.rect}
          label={hoveredTooltip.label}
        />
      )}

      {collapsed && flyout && (
        <FloatingFlyoutMenu
          targetRect={flyout.rect}
          title={flyout.title}
          items={flyout.items}
          onMouseEnter={cancelCloseFlyout}
          onMouseLeave={scheduleCloseFlyout}
          onItemClick={() => {
            setFlyout(null);
            if (mobileOpen) onCloseMobile();
          }}
        />
      )}
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block h-full shrink-0">{sidebarBody}</div>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-[200] flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
