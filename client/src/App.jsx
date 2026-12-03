import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell.jsx';
import { LoadingState, NotFoundState, SessionExpiredState } from './components/States.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { AdminClockPage } from './pages/AdminClockPage.jsx';
import { AdminHolidaysPage } from './pages/AdminHolidaysPage.jsx';
import { AdminRoutingPage } from './pages/AdminRoutingPage.jsx';
import { AdminUsersPage } from './pages/AdminUsersPage.jsx';
import { ContractorDetailPage } from './pages/ContractorDetailPage.jsx';
import { ContractorListPage } from './pages/ContractorListPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { OfficerDetailPage } from './pages/OfficerDetailPage.jsx';
import { OfficerQueuePage } from './pages/OfficerQueuePage.jsx';
import { PublicHomePage } from './pages/PublicHomePage.jsx';
import { RaiseWizardPage } from './pages/RaiseWizardPage.jsx';
import { SignInPage } from './pages/SignInPage.jsx';

function ProtectedRoute({ roles, children }) {
  const { user, loading, sessionExpired } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-paper px-4 py-12">
        <div className="mx-auto max-w-2xl">
          <LoadingState message="Checking session…" />
        </div>
      </div>
    );
  }

  if (sessionExpired) {
    return (
      <div className="min-h-screen bg-paper px-4 py-12">
        <SessionExpiredState />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/sign-in" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <AppShell>
        <NotFoundState
          backTo={user.role === 'contractor' ? '/grievances' : '/queue'}
          backLabel="Return to home"
        />
      </AppShell>
    );
  }

  return children;
}

function DashboardProtectedRoute({ children }) {
  const { user } = useAuth();
  return (
    <ProtectedRoute roles={['officer', 'admin']}>
      {user && user.role === 'officer' && user.officerLevel !== 2 && user.officerLevel !== 3 ? (
        <AppShell>
          <NotFoundState backTo="/queue" backLabel="Return to queue" />
        </AppShell>
      ) : (
        children
      )}
    </ProtectedRoute>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<PublicHomePage />} />
          <Route path="/sign-in" element={<SignInPage />} />

          <Route
            path="/grievances"
            element={
              <ProtectedRoute roles={['contractor']}>
                <ContractorListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/grievances/new"
            element={
              <ProtectedRoute roles={['contractor']}>
                <RaiseWizardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/grievances/:id"
            element={
              <ProtectedRoute roles={['contractor']}>
                <ContractorDetailPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/queue"
            element={
              <ProtectedRoute roles={['officer', 'admin']}>
                <OfficerQueuePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/all"
            element={
              <ProtectedRoute roles={['officer', 'admin']}>
                <OfficerQueuePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/queue/:id"
            element={
              <ProtectedRoute roles={['officer', 'admin']}>
                <OfficerDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <DashboardProtectedRoute>
                <DashboardPage />
              </DashboardProtectedRoute>
            }
          />
          <Route
            path="/admin/routing"
            element={
              <ProtectedRoute roles={['admin']}>
                <AdminRoutingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/holidays"
            element={
              <ProtectedRoute roles={['admin']}>
                <AdminHolidaysPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute roles={['admin']}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/clock"
            element={
              <ProtectedRoute roles={['admin']}>
                <AdminClockPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
