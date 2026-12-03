import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Clock,
  FilePlus2,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

function getNavItems(user) {
  if (!user) return [];
  if (user.role === 'contractor') {
    return [
      { to: '/grievances', label: 'My grievances', icon: FolderKanban },
      { to: '/grievances/new', label: 'Raise grievance', icon: FilePlus2 },
      { to: '/notifications', label: 'Notifications', icon: Bell }
    ];
  }
  const items = [{ to: '/queue', label: 'Queue', icon: FolderKanban }];
  if (user.role === 'admin' || user.officerLevel === 2 || user.officerLevel === 3) {
    items.push({ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard });
  }
  if (user.role === 'admin') {
    items.push({ to: '/admin/routing', label: 'Admin', icon: Settings });
  }
  items.push({ to: '/notifications', label: 'Notifications', icon: Bell });
  return items;
}

export function AppShell({ children, stickyBottomBar = null }) {
  const { user, meta, signOut } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [largerText, setLargerText] = useState(() => {
    try {
      return window.localStorage.getItem('gd_larger_text') === 'true';
    } catch {
      return false;
    }
  });
  const navigate = useNavigate();
  const navItems = getNavItems(user);

  useEffect(() => {
    document.documentElement.classList.toggle('larger-text', largerText);
    try {
      window.localStorage.setItem('gd_larger_text', String(largerText));
    } catch {
      // Ignore storage failures
    }
  }, [largerText]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const handleSignOut = async () => {
    await signOut();
    setDrawerOpen(false);
    navigate('/sign-in', { replace: true });
  };

  return (
    <div className="min-h-screen bg-paper font-body text-ink">
      {meta?.devMode && meta?.clockBannerText && (
        <div
          className="border-b border-tertiary/40 bg-tertiary-fixed/70 px-4 py-2 text-center text-body-sm font-semibold text-on-tertiary-fixed"
          role="status"
        >
          <span className="inline-flex items-center gap-2">
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{meta.clockBannerText}</span>
          </span>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-line bg-sheet/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 sm:py-2">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-line bg-surface-container-low text-ink md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <Link
              to={user?.role === 'contractor' ? '/grievances' : '/queue'}
              className="truncate font-headline text-headline-sm font-semibold text-primary"
            >
              {meta?.projectName || 'Grievance Desk'}
            </Link>
          </div>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex min-h-11 items-center gap-2 rounded-md px-3 py-2 text-label-lg transition ${
                      isActive
                        ? 'bg-primary-light text-primary'
                        : 'text-ink-muted hover:bg-surface-container hover:text-ink'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <button
              type="button"
              onClick={() => setLargerText((v) => !v)}
              aria-pressed={largerText}
              className={`inline-flex min-h-11 items-center rounded-md border px-3 py-2 text-label-md transition ${
                largerText
                  ? 'border-primary bg-primary-light text-primary'
                  : 'border-line bg-surface-container-low text-ink-muted hover:bg-surface-container hover:text-ink'
              }`}
            >
              Larger text
            </button>
            {user && (
              <div className="flex items-center gap-2 pl-2">
                <span className="max-w-40 truncate text-body-sm text-ink-muted">
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line bg-surface-container-low px-3 py-2 text-label-md text-ink transition hover:bg-surface-container"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div
        className={`fixed inset-0 z-50 flex md:hidden ${
          drawerOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation menu"
        aria-hidden={!drawerOpen}
      >
        <div
          className={`fixed inset-0 bg-ink/40 transition-opacity duration-200 ${
            drawerOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setDrawerOpen(false)}
        />
        <aside
          className={`relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-line bg-sheet p-4 shadow-md transition-transform duration-200 ${
            drawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between border-b border-line pb-3">
            <span className="font-headline text-headline-sm text-primary">
              {meta?.projectName || 'Grievance Desk'}
            </span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-ink-muted hover:bg-surface-container"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {user && (
            <div className="border-b border-line py-3 text-body-sm">
              <p className="font-semibold text-ink">{user.name}</p>
              <p className="text-ink-muted capitalize">
                {user.companyName || user.role}
              </p>
            </div>
          )}

          <nav className="mt-3 flex flex-1 flex-col gap-1" aria-label="Mobile navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setDrawerOpen(false)}
                  className={({ isActive }) =>
                    `inline-flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-label-lg ${
                      isActive
                        ? 'bg-primary-light text-primary'
                        : 'text-ink-muted hover:bg-surface-container hover:text-ink'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={() => setLargerText((v) => !v)}
              aria-pressed={largerText}
              className={`flex min-h-11 w-full items-center justify-between rounded-md border px-3 py-2 text-label-lg ${
                largerText
                  ? 'border-primary bg-primary-light text-primary'
                  : 'border-line bg-surface-container-low text-ink hover:bg-surface-container'
              }`}
            >
              <span>Larger text</span>
              <span className="text-label-sm">{largerText ? 'On' : 'Off'}</span>
            </button>
            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                className="flex min-h-11 w-full items-center gap-2 rounded-md border border-line bg-surface-container-low px-3 py-2 text-label-lg text-ink hover:bg-surface-container"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            )}
          </div>
        </aside>
      </div>

      <main className={`mx-auto max-w-6xl px-4 py-6 ${stickyBottomBar ? 'pb-24 md:pb-8' : ''}`}>
        {children}
      </main>

      {stickyBottomBar && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-sheet/95 px-4 py-3 backdrop-blur md:hidden">
          {stickyBottomBar}
        </div>
      )}
    </div>
  );
}
