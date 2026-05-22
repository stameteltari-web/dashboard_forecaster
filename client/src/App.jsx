import React, { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import Navbar from '@/components/layout/Navbar'
import FAB from '@/components/layout/FAB'
import ErrorBoundary from '@/components/shared/ErrorBoundary'

// Lazy loaded pages
const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const HarianPage = lazy(() => import('@/pages/HarianPage'))
const MingguanPage = lazy(() => import('@/pages/MingguanPage'))
const BandaraPage = lazy(() => import('@/pages/BandaraPage'))
const AerodromePage = lazy(() => import('@/pages/AerodromePage'))
const FlightDocPage = lazy(() => import('@/pages/FlightDocPage'))
const LoginPage = lazy(() => import('@/pages/LoginPage'))

// Admin Pages
const AdminLayout = lazy(() => import('@/components/layout/AdminLayout'))
const AdminForecasters = lazy(() => import('@/pages/admin/AdminForecasters'))
const AdminSOP = lazy(() => import('@/pages/admin/AdminSOP'))
const AdminTemplates = lazy(() => import('@/pages/admin/AdminTemplates'))
const AdminAssets = lazy(() => import('@/pages/admin/AdminAssets'))
const AdminUsers = lazy(() => import('@/pages/admin/AdminUsers'))
const AdminWebhooks = lazy(() => import('@/pages/admin/AdminWebhooks'))
const AdminAutoFormat = lazy(() => import('@/pages/admin/AdminAutoFormat'))
const AdminSosmed = lazy(() => import('@/pages/admin/AdminSosmed'))
const AdminHistory = lazy(() => import('@/pages/admin/AdminHistory'))
const AdminTicker = lazy(() => import('@/pages/admin/AdminTicker'))
const AdminQuickLinks = lazy(() => import('@/pages/admin/AdminQuickLinks'))
const AdminDisplay = lazy(() => import('@/pages/admin/AdminDisplay'))

const LoadingFallback = () => (
  <div className="flex items-center justify-center min-h-screen bg-slate-50">
    <div className="flex flex-col items-center gap-4">
      <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      <p className="text-slate-500 font-medium animate-pulse">Memuat halaman...</p>
    </div>
  </div>
);

export default function App() {
  return (
    <div className="bg-slate-50 text-slate-800 font-sans min-h-screen pb-10">
      <ErrorBoundary>
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            <Route path="/" element={<><Navbar /><DashboardPage /><FAB /></>} />
            <Route path="/harian" element={<><Navbar /><HarianPage /><FAB /></>} />
            <Route path="/mingguan" element={<><Navbar /><MingguanPage /><FAB /></>} />
            <Route path="/bandara" element={<><Navbar /><BandaraPage /><FAB /></>} />
            <Route path="/aerodrome" element={<><Navbar /><AerodromePage /><FAB /></>} />
            <Route path="/flight-doc" element={<><Navbar /><FlightDocPage /><FAB /></>} />
            
            {/* Auth Route */}
            <Route path="/login" element={<LoginPage />} />

            {/* Protected Admin Routes */}
            <Route path="/admin" element={<AdminLayout />}>
              <Route path="users" element={<AdminUsers />} />
              <Route path="forecasters" element={<AdminForecasters />} />
              <Route path="sop" element={<AdminSOP />} />
              <Route path="templates" element={<AdminTemplates />} />
              <Route path="webhooks" element={<AdminWebhooks />} />
              <Route path="assets" element={<AdminAssets />} />
              <Route path="auto-format" element={<AdminAutoFormat />} />
              <Route path="sosmed" element={<AdminSosmed />} />
              <Route path="history" element={<AdminHistory />} />
              <Route path="ticker" element={<AdminTicker />} />
              <Route path="quick-links" element={<AdminQuickLinks />} />
              <Route path="display" element={<AdminDisplay />} />
            </Route>
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </div>
  )
}
