import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import MainShell from '@/components/layout/MainShell';
import ErrorBoundary from '@/components/shared/ErrorBoundary';
import GlobalLoginModal from '@/components/modals/GlobalLoginModal';
import { useAuth } from '@/context/AuthContext';

// Lazy loaded pages
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const HarianPage = lazy(() => import('@/pages/HarianPage'));
const MingguanPage = lazy(() => import('@/pages/MingguanPage'));
const BandaraPage = lazy(() => import('@/pages/BandaraPage'));
const AerodromePage = lazy(() => import('@/pages/AerodromePage'));
const LewotobiPage = lazy(() => import('@/pages/LewotobiPage'));
const TafValidatorPage = lazy(() => import('@/pages/TafValidatorPage'));
const FlightDocPage = lazy(() => import('@/pages/FlightDocPage'));
// Nowcasting sementara tidak dipakai (kembali Under Construction). Halaman & API tetap dipertahankan.
// const NowcastingPage = lazy(() => import('@/pages/NowcastingPage'));
const DatabaseTafPage = lazy(() => import('@/pages/DatabaseTafPage'));
const DatabaseMetarPage = lazy(() => import('@/pages/DatabaseMetarPage'));
const TafVerificationPage = lazy(() => import('@/pages/TafVerificationPage'));
const PerformaPage = lazy(() => import('@/pages/PerformaPage'));
const UnderConstructionPage = lazy(() => import('@/pages/UnderConstructionPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const ForecasterLoginPage = lazy(() => import('@/pages/ForecasterLoginPage'));
const ForecasterProfilePage = lazy(() => import('@/pages/ForecasterProfilePage'));
// const JadwalDinasPage = lazy(() => import('@/pages/JadwalDinasPage'));

// Admin Pages
const AdminLayout = lazy(() => import('@/components/layout/AdminLayout'));
const AdminForecasters = lazy(() => import('@/pages/admin/AdminForecasters'));
const AdminSOP = lazy(() => import('@/pages/admin/AdminSOP'));
const AdminSchedules = lazy(() => import('@/pages/admin/AdminSchedules'));
const AdminTemplates = lazy(() => import('@/pages/admin/AdminTemplates'));
const AdminAssets = lazy(() => import('@/pages/admin/AdminAssets'));
const AdminUsers = lazy(() => import('@/pages/admin/AdminUsers'));
const AdminWebhooks = lazy(() => import('@/pages/admin/AdminWebhooks'));
const AdminAutoFormat = lazy(() => import('@/pages/admin/AdminAutoFormat'));
const AdminSosmed = lazy(() => import('@/pages/admin/AdminSosmed'));
const AdminHistory = lazy(() => import('@/pages/admin/AdminHistory'));
const AdminTicker = lazy(() => import('@/pages/admin/AdminTicker'));
const AdminQuickLinks = lazy(() => import('@/pages/admin/AdminQuickLinks'));
const AdminDisplay = lazy(() => import('@/pages/admin/AdminDisplay'));
const AdminDashboardProducts = lazy(() => import('@/pages/admin/AdminDashboardProducts'));
const AdminInfographics = lazy(() => import('@/pages/admin/AdminInfographics'));
const AdminDatabaseWebhooks = lazy(() => import('@/pages/admin/AdminDatabaseWebhooks'));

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

export default function App() {
  return (
    <div className="bg-[#F3F5F8] text-slate-800 font-sans min-h-screen">
      <GlobalLoginModal />
      <ErrorBoundary>
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            <Route path="/" element={<MainShell><DashboardPage /></MainShell>} />
            <Route path="/harian" element={<ProtectedRoute><MainShell><HarianPage /></MainShell></ProtectedRoute>} />
            <Route path="/mingguan" element={<ProtectedRoute><MainShell><MingguanPage /></MainShell></ProtectedRoute>} />
            <Route path="/bandara" element={<ProtectedRoute><MainShell><BandaraPage /></MainShell></ProtectedRoute>} />
            <Route path="/aerodrome" element={<ProtectedRoute><MainShell><AerodromePage /></MainShell></ProtectedRoute>} />
            <Route path="/lewotobi" element={<ProtectedRoute><MainShell><LewotobiPage /></MainShell></ProtectedRoute>} />
            <Route path="/flight-doc" element={<ProtectedRoute><MainShell><FlightDocPage /></MainShell></ProtectedRoute>} />
            {/* <Route path="/nowcasting" element={<ProtectedRoute><MainShell><NowcastingPage /></MainShell></ProtectedRoute>} /> */}
            <Route path="/nowcasting" element={<ProtectedRoute><MainShell><UnderConstructionPage title="NOWCASTING" subtitle="Peringatan Dini Cuaca Ekstrem Sesaat (Perban No. 9 Tahun 2022)" iconClass="fas fa-bolt" /></MainShell></ProtectedRoute>} />
            <Route path="/kemudahan-kebakaran" element={<ProtectedRoute><MainShell><UnderConstructionPage title="Prakiraan Kemudahan Kebakaran" subtitle="Prakiraan Tingkat Kemudahan Terjadi Kebakaran Hutan & Lahan" iconClass="fas fa-fire" /></MainShell></ProtectedRoute>} />
            <Route path="/climat" element={<ProtectedRoute><MainShell><UnderConstructionPage title="CLIMAT" subtitle="Pelaporan & Pengolahan Data Klimatologi Bulanan" iconClass="fas fa-calendar-alt" /></MainShell></ProtectedRoute>} />
            <Route path="/siaran-pers" element={<ProtectedRoute><MainShell><UnderConstructionPage title="Siaran Pers" subtitle="Penyusunan & Publikasi Siaran Pers Cuaca" iconClass="fas fa-newspaper" /></MainShell></ProtectedRoute>} />
            <Route path="/taf-validator" element={<ProtectedRoute><MainShell><TafValidatorPage /></MainShell></ProtectedRoute>} />
            <Route path="/taf-verification" element={<ProtectedRoute><MainShell><TafVerificationPage /></MainShell></ProtectedRoute>} />
            <Route path="/database/taf" element={<ProtectedRoute><MainShell><DatabaseTafPage /></MainShell></ProtectedRoute>} />
            <Route path="/database/metar" element={<ProtectedRoute><MainShell><DatabaseMetarPage /></MainShell></ProtectedRoute>} />
            <Route path="/performa" element={<ProtectedRoute><MainShell><PerformaPage /></MainShell></ProtectedRoute>} />
            <Route path="/prakicu-verifikator" element={<ProtectedRoute><MainShell><UnderConstructionPage title="Prakicu Verifikator" subtitle="Verifikasi Akurasi Prakiraan Cuaca" iconClass="fas fa-shield-alt" /></MainShell></ProtectedRoute>} />
            <Route path="/acs" element={<ProtectedRoute><MainShell><UnderConstructionPage title="ACS" subtitle="Aviation Climatological Summary" iconClass="fas fa-file-excel" /></MainShell></ProtectedRoute>} />
            <Route path="/met-report" element={<ProtectedRoute><MainShell><UnderConstructionPage title="Met Report Doc Generate" subtitle="Generator Dokumen Laporan Meteorologi" iconClass="fas fa-file-code" /></MainShell></ProtectedRoute>} />
            <Route path="/me45-get" element={<ProtectedRoute><MainShell><UnderConstructionPage title="ME45 GET" subtitle="Pengambilan & Pengolahan Data Form ME45" iconClass="fas fa-database" /></MainShell></ProtectedRoute>} />
            <Route path="/metar-auto-log" element={<ProtectedRoute><MainShell><UnderConstructionPage title="METAR AUTO LOG" subtitle="Pencatatan & Monitoring Otomatis Sandi METAR" iconClass="fas fa-scroll" /></MainShell></ProtectedRoute>} />

            {/* Auth Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forecaster-login" element={<ForecasterLoginPage />} />

            {/* Forecaster Profile (Jadwal Dinas sementara di-hide) */}
            <Route path="/profile" element={<ProtectedRoute><MainShell><ForecasterProfilePage /></MainShell></ProtectedRoute>} />
            {/* <Route path="/jadwal-dinas" element={<ProtectedRoute><MainShell><JadwalDinasPage /></MainShell></ProtectedRoute>} /> */}

            {/* Protected Admin Routes */}
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="/admin/users" replace />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="forecasters" element={<AdminForecasters />} />
              <Route path="sop" element={<AdminSOP />} />
              <Route path="schedules" element={<AdminSchedules />} />
              <Route path="templates" element={<AdminTemplates />} />
              <Route path="infographics" element={<AdminInfographics />} />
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
