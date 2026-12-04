import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { ApiError, apiFetch } from '../lib/api.js';

export function SignInPage() {
  const { user, signIn, sessionExpired } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [info, setInfo] = useState({ projectName: 'Grievance Desk', devMode: false, accounts: [] });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) {
      navigate(user.role === 'contractor' ? '/grievances' : '/queue', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    let active = true;
    apiFetch('/auth/sign-in-info')
      .then((data) => {
        if (active) setInfo(data);
      })
      .catch(() => {
        // Fallback to default title if info fetch fails
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const signedInUser = await signIn(email.trim(), password);
      navigate(signedInUser.role === 'contractor' ? '/grievances' : '/queue', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.reason);
      } else {
        setError('Unable to sign in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fillAccount = (acctEmail) => {
    setEmail(acctEmail);
    setPassword('Password@123');
    setError('');
  };

  const hasDevAccounts = Boolean(info.devMode && info.accounts?.length > 0);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper font-body px-4 py-10">
      <div
        className={`w-full ${
          hasDevAccounts ? 'max-w-4xl grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start' : 'max-w-md'
        }`}
      >
        <div className="w-full rounded-lg border border-line bg-sheet p-6 shadow-sm sm:p-8">
          <div className="border-b border-line pb-4">
            <p className="text-label-md uppercase tracking-wider text-primary">
              {info.projectName}
            </p>
            <h1 className="mt-1 font-headline text-headline-lg text-ink">Sign in</h1>
            <p className="mt-1 text-body-md text-ink-muted">
              Enter your email and password to open your desk.
            </p>
          </div>

          {sessionExpired && (
            <div
              className="mt-4 rounded-md border border-tertiary/40 bg-tertiary-light px-4 py-3 text-body-sm text-on-tertiary-container"
              role="status"
            >
              Your session expired. Please sign in again.
            </div>
          )}

          {error && (
            <div
              className="mt-4 flex items-start gap-2 rounded-md border border-error/30 bg-error-light px-4 py-3 text-body-sm text-error"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="signin-email" className="block text-label-lg text-ink">
                Email address
              </label>
              <input
                id="signin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label htmlFor="signin-password" className="block text-label-lg text-ink">
                Password
              </label>
              <input
                id="signin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-primary px-5 py-2.5 text-label-lg text-on-primary transition hover:bg-primary-container disabled:opacity-60"
            >
              <span>{submitting ? 'Signing in…' : 'Sign in'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>

        {hasDevAccounts && (
          <div className="w-full rounded-lg border border-line bg-sheet p-6 shadow-sm sm:p-8">
            <div className="flex items-center gap-2 border-b border-line pb-4 text-label-md text-ink-muted">
              <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Quick fill (dev accounts)</span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-2">
              {info.accounts.map((acct) => (
                <button
                  key={acct.id}
                  type="button"
                  onClick={() => fillAccount(acct.email)}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-line bg-surface-container-low px-3 py-2 text-left text-body-sm transition hover:bg-surface-container"
                >
                  <span className="font-semibold text-ink">{acct.name}</span>
                  <span className="text-right text-ink-muted capitalize">
                    {acct.companyName || (acct.level ? `Level ${acct.level} officer` : acct.role)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
