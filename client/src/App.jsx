import React, { Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import MainShell from '@/components/layout/MainShell';
import ErrorBoundary from '@/components/shared/ErrorBoundary';
import ProductAlarm from '@/components/alarm/ProductAlarm';
import BmkgSatuHost from '@/components/bmkgsatu/BmkgSatuHost';
import GlobalLoginModal from '@/components/modals/GlobalLoginModal';
import { useAuth } from '@/context/AuthContext';
import { useRealtimeConnection } from '@/hooks/useRealtime';
import lazyWithRetry from '@/utils/lazyWithRetry';

// Lazy loaded pages
const DashboardPage = lazyWithRetry(() => import('@/pages/DashboardPage'));
const HarianPage = lazyWithRetry(() => import('@/pages/HarianPage'));
const MingguanPage = lazyWithRetry(() => import('@/pages/MingguanPage'));
const BandaraPage = lazyWithRetry(() => import('@/pages/BandaraPage'));
const AerodromePage = lazyWithRetry(() => import('@/pages/AerodromePage'));
const LewotobiPage = lazyWithRetry(() => import('@/pages/LewotobiPage'));
const TafValidatorPage = lazyWithRetry(() => import('@/pages/TafValidatorPage'));
const MetReportPage = lazyWithRetry(() => import('@/pages/MetReportPage'));
const Me45Page = lazyWithRetry(() => import('@/pages/Me45Page'));
const MetarDocPage = lazyWithRetry(() => import('@/pages/MetarDocPage'));
const WxrevPage = lazyWithRetry(() => import('@/pages/WxrevPage'));
const MetReportTextPage = lazyWithRetry(() => import('@/pages/MetReportTextPage'));
const MetarValidatorPage = lazyWithRetry(() => import('@/pages/MetarValidatorPage'));
const FlightDocPage = lazyWithRetry(() => import('@/pages/FlightDocPage'));
// Nowcasting sementara tidak dipakai (kembali Under Construction). Halaman & API tetap dipertahankan.
// const NowcastingPage = lazyWithRetry(() => import('@/pages/NowcastingPage'));
const NowcastingHubPage = lazyWithRetry(() => import('@/pages/NowcastingHubPage'));
const NowcastingHelperPage = lazyWithRetry(() => import('@/pages/NowcastingHelperPage'));
const DatabaseTafPage = lazyWithRetry(() => import('@/pages/DatabaseTafPage'));
const DatabaseMetarPage = lazyWithRetry(() => import('@/pages/DatabaseMetarPage'));
const DatabaseMetReportPage = lazyWithRetry(() => import('@/pages/DatabaseMetReportPage'));
const PrakicuVerifikatorPage = lazyWithRetry(() => import('@/pages/PrakicuVerifikatorPage'));
const TafVerificationPage = lazyWithRetry(() => import('@/pages/TafVerificationPage'));
const BmkgSatuPage = lazyWithRetry(() => import('@/pages/BmkgSatuPage'));
const PerformaPage = lazyWithRetry(() => import('@/pages/PerformaPage'));
const TutorialPage = lazyWithRetry(() => import('@/pages/TutorialPage'));
const UnderConstructionPage = lazyWithRetry(() => import('@/pages/UnderConstructionPage'));
const LoginPage = lazyWithRetry(() => import('@/pages/LoginPage'));
const ForecasterLoginPage = lazyWithRetry(() => import('@/pages/ForecasterLoginPage'));
const ForecasterProfilePage = lazyWithRetry(() => import('@/pages/ForecasterProfilePage'));
// const JadwalDinasPage = lazyWithRetry(() => import('@/pages/JadwalDinasPage'));

// Admin Pages
const AdminLayout = lazyWithRetry(() => import('@/components/layout/AdminLayout'));
const AdminSummary = lazyWithRetry(() => import('@/pages/admin/AdminSummary'));
const AdminAuditLog = lazyWithRetry(() => import('@/pages/admin/AdminAuditLog'));
const AdminForecasters = lazyWithRetry(() => import('@/pages/admin/AdminForecasters'));
const AdminSOP = lazyWithRetry(() => import('@/pages/admin/AdminSOP'));
const AdminSchedules = lazyWithRetry(() => import('@/pages/admin/AdminSchedules'));
const AdminTemplates = lazyWithRetry(() => import('@/pages/admin/AdminTemplates'));
const AdminAssets = lazyWithRetry(() => import('@/pages/admin/AdminAssets'));
const AdminUsers = lazyWithRetry(() => import('@/pages/admin/AdminUsers'));
const AdminWebhooks = lazyWithRetry(() => import('@/pages/admin/AdminWebhooks'));
const AdminAutoFormat = lazyWithRetry(() => import('@/pages/admin/AdminAutoFormat'));
const AdminSosmed = lazyWithRetry(() => import('@/pages/admin/AdminSosmed'));
const AdminHistory = lazyWithRetry(() => import('@/pages/admin/AdminHistory'));
const AdminTicker = lazyWithRetry(() => import('@/pages/admin/AdminTicker'));
const AdminQuickLinks = lazyWithRetry(() => import('@/pages/admin/AdminQuickLinks'));
const AdminDisplay = lazyWithRetry(() => import('@/pages/admin/AdminDisplay'));
const AdminDashboardProducts = lazyWithRetry(() => import('@/pages/admin/AdminDashboardProducts'));
const AdminInfographics = lazyWithRetry(() => import('@/pages/admin/AdminInfographics'));
const AdminInfographicVisual = lazyWithRetry(() => import('@/pages/admin/AdminInfographicVisual'));
const AdminDatabaseWebhooks = lazyWithRetry(() => import('@/pages/admin/AdminDatabaseWebhooks'));

const LoadingFallback = () => (
  <div className="flex items-center justify-center min-h-screen bg-[#F3F5F8]">
    <div className="flex flex-col items-center gap-4">
      <div className="w-12 h-12 border-4 border-[#1A499A] border-t-[#FAC016] rounded-full animate-spin" />
      <p className="text-[#182168] font-semibold animate-pulse text-sm">Memuat halaman...</p>
    </div>
  </div>
);

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <LoadingFallback />;
  if (!isAuthenticated) return <Navigate to="/forecaster-login" replace />;
  return children;
}

// Dashboard publik, tetapi menunggu cek sesi agar kartu "Login untuk Akses" tidak berkedip bagi yang sudah login.
function AuthReady({ children }) {
  const { loading } = useAuth();
  return loading ? <LoadingFallback /> : children;
}

export default function App() {
  const { user } = useAuth();
  useRealtimeConnection(user?.id);
  return (
    <div className="bg-[#F3F5F8] text-slate-800 font-sans min-h-screen">
      <GlobalLoginModal />
      {user && <ProductAlarm />}
      {user && <BmkgSatuHost key={user.id} />}
      <ErrorBoundary>
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            <Route path="/" element={<AuthReady><MainShell><DashboardPage /></MainShell></AuthReady>} />
            <Route path="/tutorial" element={<MainShell><TutorialPage /></MainShell>} />
            <Route path="/tutorial/:slug" element={<MainShell><TutorialPage /></MainShell>} />
            <Route path="/harian" element={<ProtectedRoute><MainShell><HarianPage /></MainShell></ProtectedRoute>} />
            <Route path="/mingguan" element={<ProtectedRoute><MainShell><MingguanPage /></MainShell></ProtectedRoute>} />
            <Route path="/bandara" element={<ProtectedRoute><MainShell><BandaraPage /></MainShell></ProtectedRoute>} />
            <Route path="/aerodrome" element={<ProtectedRoute><MainShell><AerodromePage /></MainShell></ProtectedRoute>} />
            <Route path="/lewotobi" element={<ProtectedRoute><MainShell><LewotobiPage /></MainShell></ProtectedRoute>} />
            <Route path="/flight-doc" element={<ProtectedRoute><MainShell><FlightDocPage /></MainShell></ProtectedRoute>} />
            {/* <Route path="/nowcasting" element={<ProtectedRoute><MainShell><NowcastingPage /></MainShell></ProtectedRoute>} /> */}
            <Route path="/nowcasting" element={<ProtectedRoute><MainShell><NowcastingHubPage /></MainShell></ProtectedRoute>} />
            <Route path="/kemudahan-kebakaran" element={<ProtectedRoute><MainShell><UnderConstructionPage title="Prakiraan Kemudahan Kebakaran" subtitle="Prakiraan Tingkat Kemudahan Terjadi Kebakaran Hutan & Lahan" iconClass="fas fa-fire" /></MainShell></ProtectedRoute>} />
            <Route path="/climat" element={<ProtectedRoute><MainShell><UnderConstructionPage title="CLIMAT" subtitle="Pelaporan & Pengolahan Data Klimatologi Bulanan" iconClass="fas fa-calendar-alt" /></MainShell></ProtectedRoute>} />
            <Route path="/siaran-pers" element={<ProtectedRoute><MainShell><UnderConstructionPage title="Siaran Pers" subtitle="Penyusunan & Publikasi Siaran Pers Cuaca" iconClass="fas fa-newspaper" /></MainShell></ProtectedRoute>} />
            {/* Tools */}
            <Route path="/helper-nowcasting" element={<ProtectedRoute><MainShell><NowcastingHelperPage /></MainShell></ProtectedRoute>} />
            <Route path="/metar-validator" element={<ProtectedRoute><MainShell><MetarValidatorPage /></MainShell></ProtectedRoute>} />
            <Route path="/get-wxrev" element={<ProtectedRoute><MainShell><WxrevPage /></MainShell></ProtectedRoute>} />
            <Route path="/metar-doc" element={<ProtectedRoute><MainShell><MetarDocPage /></MainShell></ProtectedRoute>} />
            <Route path="/taf-validator" element={<ProtectedRoute><MainShell><TafValidatorPage /></MainShell></ProtectedRoute>} />
            <Route path="/taf-verification" element={<ProtectedRoute><MainShell><TafVerificationPage /></MainShell></ProtectedRoute>} />
            <Route path="/database/taf" element={<ProtectedRoute><MainShell><DatabaseTafPage /></MainShell></ProtectedRoute>} />
            <Route path="/database/metar" element={<ProtectedRoute><MainShell><DatabaseMetarPage /></MainShell></ProtectedRoute>} />
            <Route path="/database/met-report" element={<ProtectedRoute><MainShell><DatabaseMetReportPage /></MainShell></ProtectedRoute>} />
            <Route path="/bmkgsatu" element={<ProtectedRoute><MainShell showFab={false}><BmkgSatuPage /></MainShell></ProtectedRoute>} />
            <Route path="/performa" element={<ProtectedRoute><MainShell><PerformaPage /></MainShell></ProtectedRoute>} />
            <Route path="/prakicu-verifikator" element={<ProtectedRoute><MainShell><PrakicuVerifikatorPage /></MainShell></ProtectedRoute>} />
            <Route path="/acs" element={<ProtectedRoute><MainShell><UnderConstructionPage title="ACS" subtitle="Aviation Climatological Summary" iconClass="fas fa-file-excel" /></MainShell></ProtectedRoute>} />
            <Route path="/met-report" element={<ProtectedRoute><MainShell><MetReportPage /></MainShell></ProtectedRoute>} />
            <Route path="/met-report-teks" element={<ProtectedRoute><MainShell><MetReportTextPage /></MainShell></ProtectedRoute>} />
            <Route path="/me45-get" element={<ProtectedRoute><MainShell><Me45Page /></MainShell></ProtectedRoute>} />
            <Route path="/metar-auto-log" element={<ProtectedRoute><MainShell><UnderConstructionPage title="METAR AUTO LOG" subtitle="Pencatatan & Monitoring Otomatis Sandi METAR" iconClass="fas fa-scroll" /></MainShell></ProtectedRoute>} />

            {/* Auth Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forecaster-login" element={<ForecasterLoginPage />} />

            {/* Forecaster Profile (Jadwal Dinas sementara di-hide) */}
            <Route path="/profile" element={<ProtectedRoute><MainShell><ForecasterProfilePage /></MainShell></ProtectedRoute>} />
            {/* <Route path="/jadwal-dinas" element={<ProtectedRoute><MainShell><JadwalDinasPage /></MainShell></ProtectedRoute>} /> */}

            {/* Protected Admin Routes */}
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminSummary />} />
              <Route path="audit-log" element={<AdminAuditLog />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="forecasters" element={<AdminForecasters />} />
              <Route path="sop" element={<AdminSOP />} />
              <Route path="schedules" element={<AdminSchedules />} />
              <Route path="templates" element={<AdminTemplates />} />
              <Route path="infographics" element={<AdminInfographics />} />
              <Route path="infographics/:slideId/visual" element={<AdminInfographicVisual />} />
              <Route path="webhooks" element={<AdminWebhooks />} />
              <Route path="assets" element={<AdminAssets />} />
              <Route path="auto-format" element={<AdminAutoFormat />} />
              <Route path="sosmed" element={<AdminSosmed />} />
              <Route path="history" element={<AdminHistory />} />
              <Route path="ticker" element={<AdminTicker />} />
              <Route path="quick-links" element={<AdminQuickLinks />} />
              <Route path="display" element={<AdminDisplay />} />
              <Route path="dashboard-products" element={<AdminDashboardProducts />} />
              <Route path="database-webhooks" element={<AdminDatabaseWebhooks />} />
            </Route>
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
