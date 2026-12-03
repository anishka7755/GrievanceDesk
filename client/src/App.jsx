import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell.jsx';
import { LoadingState, NotFoundState, SessionExpiredState } from './components/States.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { ContractorDetailPage } from './pages/ContractorDetailPage.jsx';
import { ContractorListPage } from './pages/ContractorListPage.jsx';
import { NotificationsPage } from './pages/NotificationsPage.jsx';
import { OfficerDetailPage } from './pages/OfficerDetailPage.jsx';
import { OfficerQueuePage } from './pages/OfficerQueuePage.jsx';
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

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-paper px-4 py-12">
        <div className="mx-auto max-w-2xl">
          <LoadingState />
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/sign-in" replace />;
  return <Navigate to={user.role === 'contractor' ? '/grievances' : '/queue'} replace />;
}

function ComingInNextChunk({ title }) {
  return (
    <AppShell>
      <div className="rounded-lg border border-line bg-sheet p-6">
        <h1 className="font-serif text-headline-md text-ink">{title}</h1>
        <p className="mt-2 text-body-md text-ink-muted">
          This screen is scheduled for the next UI chunk.
        </p>
      </div>
    </AppShell>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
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
              <ProtectedRoute roles={['officer', 'admin']}>
                <ComingInNextChunk title="Dashboard" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/routing"
            element={
              <ProtectedRoute roles={['admin']}>
                <ComingInNextChunk title="Admin settings" />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
