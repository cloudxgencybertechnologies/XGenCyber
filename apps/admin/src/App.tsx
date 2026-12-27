import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.js';
import { RequireAuth } from './auth/RequireAuth.js';
import { RequireStage } from './auth/RequireStage.js';
import { AppShell } from './components/layout/AppShell.js';
import { LoginPage } from './pages/LoginPage.js';
import { EnrollPage } from './pages/EnrollPage.js';
import { AcceptInvitePage } from './pages/AcceptInvitePage.js';
import { EnrollSetupPage } from './pages/EnrollSetupPage.js';
import { RecoveryCodesPage } from './pages/RecoveryCodesPage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';

// Authenticated admin pages loaded lazily with named export adaptation
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage.js').then((m) => ({ default: m.DashboardPage })),
);
const ServicesPage = lazy(() =>
  import('./pages/ServicesPage.js').then((m) => ({ default: m.ServicesPage })),
);
const ServiceFormPage = lazy(() =>
  import('./pages/ServiceFormPage.js').then((m) => ({ default: m.ServiceFormPage })),
);
const GroupsPage = lazy(() =>
  import('./pages/GroupsPage.js').then((m) => ({ default: m.GroupsPage })),
);
const LeadsPage = lazy(() =>
  import('./pages/LeadsPage.js').then((m) => ({ default: m.LeadsPage })),
);
const LeadDetailPage = lazy(() =>
  import('./pages/LeadDetailPage.js').then((m) => ({ default: m.LeadDetailPage })),
);
const SettingsListPage = lazy(() =>
  import('./pages/SettingsListPage.js').then((m) => ({ default: m.SettingsListPage })),
);
const SettingsEditorPage = lazy(() =>
  import('./pages/SettingsEditorPage.js').then((m) => ({ default: m.SettingsEditorPage })),
);
const TeamPage = lazy(() =>
  import('./pages/TeamPage.js').then((m) => ({ default: m.TeamPage })),
);
const FaqsPage = lazy(() =>
  import('./pages/FaqsPage.js').then((m) => ({ default: m.FaqsPage })),
);
const DownloadsPage = lazy(() =>
  import('./pages/DownloadsPage.js').then((m) => ({ default: m.DownloadsPage })),
);
const BlogPage = lazy(() =>
  import('./pages/BlogPage.js').then((m) => ({ default: m.BlogPage })),
);
const NewsroomPage = lazy(() =>
  import('./pages/NewsroomPage.js').then((m) => ({ default: m.NewsroomPage })),
);
const TestimonialsPage = lazy(() =>
  import('./pages/TestimonialsPage.js').then((m) => ({ default: m.TestimonialsPage })),
);
const GalleryPage = lazy(() =>
  import('./pages/GalleryPage.js').then((m) => ({ default: m.GalleryPage })),
);
const UsersPage = lazy(() =>
  import('./pages/UsersPage.js').then((m) => ({ default: m.UsersPage })),
);
const AuditLogsPage = lazy(() =>
  import('./pages/AuditLogsPage.js').then((m) => ({ default: m.AuditLogsPage })),
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage.js').then((m) => ({ default: m.ProfilePage })),
);

function SuspenseOutlet(): React.JSX.Element {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-live="polite"
          className="p-8 text-center text-sm font-medium text-slate animate-pulse"
        >
          Loading...
        </div>
      }
    >
      <Outlet />
    </Suspense>
  );
}

export default function App(): React.JSX.Element {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public / Unauthenticated Entry Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/enroll" element={<EnrollPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />

          {/* Pending Enrollment Stage Guarded Routes */}
          <Route element={<RequireStage stage="pending_enrollment" />}>
            <Route path="/enroll/setup" element={<EnrollSetupPage />} />
            <Route path="/enroll/recovery" element={<RecoveryCodesPage />} />
          </Route>

          {/* Authenticated Admin Stage Guarded Routes (Rendered inside AppShell) */}
          <Route element={<RequireAuth />}>
            <Route element={<AppShell />}>
              <Route element={<SuspenseOutlet />}>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/services" element={<ServicesPage />} />
                <Route path="/services/new" element={<ServiceFormPage mode="create" />} />
                <Route path="/services/:id" element={<ServiceFormPage mode="edit" />} />
                <Route path="/groups" element={<GroupsPage />} />
                <Route path="/leads" element={<LeadsPage />} />
                <Route path="/leads/:id" element={<LeadDetailPage />} />
                <Route path="/settings" element={<SettingsListPage />} />
                <Route path="/settings/:key" element={<SettingsEditorPage />} />
                <Route path="/team" element={<TeamPage />} />
                <Route path="/faqs" element={<FaqsPage />} />
                <Route path="/downloads" element={<DownloadsPage />} />
                <Route path="/blog" element={<BlogPage />} />
                <Route path="/newsroom" element={<NewsroomPage />} />
                <Route path="/testimonials" element={<TestimonialsPage />} />
                <Route path="/gallery" element={<GalleryPage />} />
                <Route path="/users" element={<UsersPage />} />
                <Route path="/audit-logs" element={<AuditLogsPage />} />
                <Route path="/profile" element={<ProfilePage />} />
              </Route>
            </Route>
          </Route>

          {/* Fallback 404 Route */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
