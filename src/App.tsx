import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AdminRoute } from './components/AdminRoute';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { AdminLayout } from './components/admin/AdminLayout';
import { Skeleton } from './components/ui';
import { LandingPage } from './pages/LandingPage';
import { DownloadPage } from './pages/DownloadPage';
import { LoginPage } from './pages/LoginPage';
import { DiscordCallbackPage } from './pages/DiscordCallbackPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { FaqPage } from './pages/FaqPage';
import { DeleteAccountPage } from './pages/DeleteAccountPage';
import { DeletionScheduledPage } from './pages/DeletionScheduledPage';
import { PendingDeletionPage } from './pages/PendingDeletionPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { DashboardPage } from './pages/DashboardPage';
import { LibraryPage } from './pages/LibraryPage';
import { SessionFormPage } from './pages/SessionFormPage';
import { TrashPage } from './pages/TrashPage';
import { SettingsPage } from './pages/SettingsPage';

const GameDetailPage = lazy(() =>
  import('./pages/GameDetailPage').then(m => ({ default: m.GameDetailPage }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then(m => ({ default: m.AnalyticsPage }))
);
const VoicePage = lazy(() =>
  import('./pages/VoicePage').then(m => ({ default: m.VoicePage }))
);
const AdminOverviewPage = lazy(() =>
  import('./pages/admin/AdminOverviewPage').then(m => ({ default: m.AdminOverviewPage }))
);
const AdminCatalogPage = lazy(() =>
  import('./pages/admin/AdminCatalogPage').then(m => ({ default: m.AdminCatalogPage }))
);
const AdminReportsPage = lazy(() =>
  import('./pages/admin/AdminReportsPage').then(m => ({ default: m.AdminReportsPage }))
);

function PageFallback() {
  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <Skeleton height={32} width="40%" />
      <Skeleton height={200} />
    </div>
  );
}

function WelcomeRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/', search, hash }} replace />;
}

function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        {/* Public — must stay outside ProtectedRoute (unauth -> /) */}
        <Route path="/" element={<LandingPage />} />
        {/* Full-page /welcome is 301 -> / in nginx; redirect in-app hits too */}
        <Route path="/welcome" element={<WelcomeRedirect />} />
        {/* Full-page /download is 301 -> /download/ in nginx; redirect in-app hits too */}
        <Route path="/download" element={<Navigate to="/download/" replace />} />
        <Route path="/download/" element={<DownloadPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/auth/discord/callback" element={<DiscordCallbackPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/delete-account" element={<DeleteAccountPage />} />
        <Route path="/account/deletion-scheduled" element={<DeletionScheduledPage />} />
        <Route path="/account/pending-deletion" element={<PendingDeletionPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/app" element={<DashboardPage />} />
            <Route path="/library" element={<LibraryPage />} />
            <Route path="/library/:gameId" element={<GameDetailPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/sessions/new" element={<SessionFormPage />} />
            <Route path="/sessions/:id/edit" element={<SessionFormPage />} />
            <Route path="/voice" element={<VoicePage />} />
            <Route path="/trash" element={<TrashPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route element={<AdminRoute />}>
              <Route element={<AdminLayout />}>
                <Route path="/admin" element={<AdminOverviewPage />} />
                <Route path="/admin/reports" element={<AdminReportsPage />} />
                <Route path="/admin/catalog" element={<AdminCatalogPage />} />
              </Route>
            </Route>
          </Route>
        </Route>
        {/* Unmatched -> 404 */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export default App;