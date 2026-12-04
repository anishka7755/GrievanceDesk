import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Package,
  Plus,
  Route,
  Search,
  Shield,
  UserPlus,
  Users,
  X,
  XCircle
} from 'lucide-react';
import { AdminTabs } from '../components/AdminTabs.jsx';
import { AppShell } from '../components/AppShell.jsx';
import { ErrorState, LoadingState } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';

function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || 'U';
}

function roleScopeText(u) {
  if (u.role === 'contractor') return u.companyName || 'Contractor company';
  if (u.role === 'officer') return `Level ${u.officerLevel}`;
  return 'System wide';
}

export function AdminUsersPage() {
  const { user: currentUser, handleApiError } = useAuth();
  const [users, setUsers] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState('users'); // users | packages
  const [searchQuery, setSearchQuery] = useState('');
  const [togglingId, setTogglingId] = useState(null);

  // Add user modal
  const [showAddUser, setShowAddUser] = useState(false);
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState('contractor');
  const [uCompanyId, setUCompanyId] = useState('');
  const [uLevel, setULevel] = useState('1');
  const [userSaving, setUserSaving] = useState(false);
  const [userError, setUserError] = useState('');

  // Add package modal
  const [showAddPkg, setShowAddPkg] = useState(false);
  const [pCode, setPCode] = useState('');
  const [pName, setPName] = useState('');
  const [pkgSaving, setPkgSaving] = useState(false);
  const [pkgError, setPkgError] = useState('');

  // Add company modal
  const [showAddCompany, setShowAddCompany] = useState(false);
  const [cName, setCName] = useState('');
  const [companySaving, setCompanySaving] = useState(false);
  const [companyError, setCompanyError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [usersRes, pkgRes] = await Promise.all([
        apiFetch('/admin/users'),
        apiFetch('/admin/packages')
      ]);
      setUsers(usersRes.users || []);
      setCompanies(usersRes.companies || []);
      setPackages(pkgRes.packages || []);
      if (usersRes.companies?.length && !uCompanyId) {
        setUCompanyId(String(usersRes.companies[0].id));
      }
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not load users and packages.');
    } finally {
      setLoading(false);
    }
  }, [handleApiError, uCompanyId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!showAddUser && !showAddPkg && !showAddCompany) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (!userSaving) setShowAddUser(false);
        if (!pkgSaving) setShowAddPkg(false);
        if (!companySaving) setShowAddCompany(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAddUser, showAddPkg, showAddCompany, userSaving, pkgSaving, companySaving]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const hay = `${u.name} ${u.email} ${u.role} ${u.companyName || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [users, searchQuery]);

  const handleToggleActive = async (u) => {
    setTogglingId(u.id);
    setError('');
    try {
      await apiFetch(`/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !u.active })
      });
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not update user status.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setUserSaving(true);
    setUserError('');
    try {
      await apiFetch('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: uName,
          email: uEmail,
          password: uPassword,
          role: uRole,
          companyId: uRole === 'contractor' ? Number(uCompanyId) : null,
          officerLevel: uRole === 'officer' ? Number(uLevel) : null
        })
      });
      setUName('');
      setUEmail('');
      setUPassword('');
      setShowAddUser(false);
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setUserError(err.reason || 'Could not create user.');
    } finally {
      setUserSaving(false);
    }
  };

  const handleCreatePackage = async (e) => {
    e.preventDefault();
    setPkgSaving(true);
    setPkgError('');
    try {
      await apiFetch('/admin/packages', {
        method: 'POST',
        body: JSON.stringify({ code: pCode, name: pName })
      });
      setPCode('');
      setPName('');
      setShowAddPkg(false);
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setPkgError(err.reason || 'Could not create package.');
    } finally {
      setPkgSaving(false);
    }
  };

  const handleCreateCompany = async (e) => {
    e.preventDefault();
    setCompanySaving(true);
    setCompanyError('');
    try {
      const res = await apiFetch('/admin/companies', {
        method: 'POST',
        body: JSON.stringify({ name: cName })
      });
      setCName('');
      setShowAddCompany(false);
      if (res?.company?.id) {
        setUCompanyId(String(res.company.id));
      }
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setCompanyError(err.reason || 'Could not create company.');
    } finally {
      setCompanySaving(false);
    }
  };

  return (
    <AppShell>
      <AdminTabs />

      <div className="space-y-6">
        <div>
          <h1 className="font-headline text-headline-lg font-semibold text-on-surface">
            Users and packages
          </h1>
          <p className="mt-1 text-body-md text-on-surface-variant">
            Manage user accounts, role access, and contract packages.
          </p>
        </div>

        <section className="flex items-start gap-3 rounded-xl border border-line bg-surface-container-low p-4">
          <Shield className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="text-label-md font-semibold text-on-surface">Role Access Rules</p>
            <p className="text-body-sm text-on-surface-variant">
              Contractors only see their own company&apos;s grievances. Officers act on grievances
              assigned to them. Internal notes are hidden from contractors.
            </p>
          </div>
        </section>

        <div className="flex gap-3 border-b border-line" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'users'}
            onClick={() => setActiveTab('users')}
            className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-4 py-2 text-label-lg font-semibold transition ${
              activeTab === 'users'
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>Users</span>
            <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-label-sm">
              {users.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'packages'}
            onClick={() => setActiveTab('packages')}
            className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-4 py-2 text-label-lg font-semibold transition ${
              activeTab === 'packages'
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            <span>Packages</span>
            <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-label-sm">
              {packages.length}
            </span>
          </button>
        </div>

        {loading && <LoadingState message="Loading registry…" />}
        {!loading && error && <ErrorState message={error} onRetry={loadAll} />}

        {!loading && !error && activeTab === 'users' && (
          <div className="space-y-4">
            <div className="flex flex-col items-stretch justify-between gap-3 rounded-xl border border-line bg-surface-container-lowest p-4 shadow-xs sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by user name, email, or role…"
                  aria-label="Search users"
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-low pl-10 pr-4 text-body-md text-on-surface"
                />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => {
                    setCompanyError('');
                    setShowAddCompany(true);
                  }}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line bg-surface-container-low px-4 py-2 text-label-lg font-semibold text-on-surface hover:bg-surface-container"
                >
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                  <span>Add Company</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserError('');
                    setShowAddUser(true);
                  }}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2 text-label-lg font-semibold text-on-primary shadow-xs hover:bg-primary-container"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Add User</span>
                </button>
              </div>
            </div>

            {/* Desktop Users Table */}
            <div className="hidden overflow-hidden rounded-xl border border-line bg-surface-container-lowest shadow-xs md:block">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-line bg-surface-container-low text-label-md text-on-surface-variant">
                      <th className="px-4 py-3 font-semibold">User</th>
                      <th className="px-4 py-3 font-semibold">Email</th>
                      <th className="px-4 py-3 font-semibold">Role</th>
                      <th className="px-4 py-3 font-semibold">Scope</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container text-body-sm">
                    {filteredUsers.map((u) => {
                      const isSelf = u.id === currentUser?.id;
                      return (
                        <tr key={u.id} className="hover:bg-surface-container-low/60">
                          <td className="px-4 py-3.5 font-semibold text-on-surface">
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-label-sm font-semibold text-primary">
                                {initials(u.name)}
                              </span>
                              <span>{u.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-on-surface-variant">
                            {u.email}
                          </td>
                          <td className="px-4 py-3.5 capitalize text-on-surface">{u.role}</td>
                          <td className="px-4 py-3.5 text-on-surface-variant">{roleScopeText(u)}</td>
                          <td className="px-4 py-3.5">
                            {u.active ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-primary-light px-2.5 py-0.5 text-label-sm font-semibold text-primary">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-error-container px-2.5 py-0.5 text-label-sm font-semibold text-error">
                                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                Inactive
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <button
                              type="button"
                              disabled={isSelf || togglingId === u.id}
                              onClick={() => handleToggleActive(u)}
                              className={`min-h-11 rounded-md px-3 py-1 text-label-sm font-semibold transition disabled:opacity-40 ${
                                u.active
                                  ? 'text-error hover:bg-error-container/40'
                                  : 'text-primary hover:bg-primary-light/60'
                              }`}
                            >
                              {u.active ? 'Deactivate' : 'Reactivate'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Users Cards */}
            <div className="space-y-3 md:hidden">
              {filteredUsers.map((u) => {
                const isSelf = u.id === currentUser?.id;
                return (
                  <div
                    key={u.id}
                    className="rounded-xl border border-line bg-surface-container-lowest p-4 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-on-surface">{u.name}</p>
                        <p className="break-all font-mono text-label-sm text-on-surface-variant">
                          {u.email}
                        </p>
                      </div>
                      {u.active ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-light px-2.5 py-0.5 text-label-sm font-semibold text-primary">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-error-container px-2.5 py-0.5 text-label-sm font-semibold text-error">
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Inactive
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-body-sm">
                      <span className="capitalize text-on-surface-variant">
                        {u.role} · {roleScopeText(u)}
                      </span>
                      <button
                        type="button"
                        disabled={isSelf || togglingId === u.id}
                        onClick={() => handleToggleActive(u)}
                        className={`min-h-11 rounded-md px-3 py-1 text-label-md font-semibold disabled:opacity-40 ${
                          u.active ? 'text-error' : 'text-primary'
                        }`}
                      >
                        {u.active ? 'Deactivate' : 'Reactivate'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!loading && !error && activeTab === 'packages' && (
          <div className="space-y-4">
            <div className="flex flex-col items-stretch justify-between gap-3 rounded-xl border border-line bg-surface-container-lowest p-4 shadow-xs sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <Route className="h-6 w-6 text-primary" aria-hidden="true" />
                <div>
                  <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
                    Contract Packages
                  </h2>
                  <p className="text-body-sm text-on-surface-variant">
                    {packages.length} active {packages.length === 1 ? 'package' : 'packages'}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPkgError('');
                  setShowAddPkg(true);
                }}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2 text-label-lg font-semibold text-on-primary shadow-xs hover:bg-primary-container"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Package</span>
              </button>
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-surface-container-lowest shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-line bg-surface-container-low text-label-md text-on-surface-variant">
                      <th className="px-4 py-3 font-semibold">Package Code</th>
                      <th className="px-4 py-3 font-semibold">Package Name</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container text-body-sm">
                    {packages.map((pkg) => (
                      <tr key={pkg.id} className="hover:bg-surface-container-low/60">
                        <td className="px-4 py-3.5 font-mono font-semibold text-primary">
                          {pkg.code}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-on-surface">{pkg.name}</td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary-light px-2.5 py-0.5 text-label-sm font-semibold text-primary">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Active
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add User Dialog */}
      {showAddUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-user-title"
        >
          <div className="w-full max-w-md rounded-xl border border-line bg-sheet p-6 shadow-md">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="add-user-title" className="font-headline text-headline-sm font-semibold text-ink">
                Add user
              </h2>
              <button
                type="button"
                onClick={() => !userSaving && setShowAddUser(false)}
                aria-label="Close dialog"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-ink-muted hover:bg-surface-container"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label htmlFor="u-name" className="mb-1 block text-label-md font-semibold text-ink">
                  Full name
                </label>
                <input
                  id="u-name"
                  type="text"
                  required
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md"
                />
              </div>
              <div>
                <label htmlFor="u-email" className="mb-1 block text-label-md font-semibold text-ink">
                  Email
                </label>
                <input
                  id="u-email"
                  type="email"
                  required
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md"
                />
              </div>
              <div>
                <label htmlFor="u-pass" className="mb-1 block text-label-md font-semibold text-ink">
                  Initial password
                </label>
                <input
                  id="u-pass"
                  type="password"
                  required
                  minLength={8}
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md"
                />
              </div>
              <div>
                <label htmlFor="u-role" className="mb-1 block text-label-md font-semibold text-ink">
                  Role
                </label>
                <select
                  id="u-role"
                  value={uRole}
                  onChange={(e) => setURole(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md"
                >
                  <option value="contractor">Contractor</option>
                  <option value="officer">Officer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              {uRole === 'contractor' && (
                <div>
                  <label htmlFor="u-company" className="mb-1 block text-label-md font-semibold text-ink">
                    Company
                  </label>
                  <select
                    id="u-company"
                    value={uCompanyId}
                    onChange={(e) => setUCompanyId(e.target.value)}
                    required
                    className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md"
                  >
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {uRole === 'officer' && (
                <div>
                  <label htmlFor="u-level" className="mb-1 block text-label-md font-semibold text-ink">
                    Officer level
                  </label>
                  <select
                    id="u-level"
                    value={uLevel}
                    onChange={(e) => setULevel(e.target.value)}
                    className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md"
                  >
                    <option value="1">Level 1</option>
                    <option value="2">Level 2</option>
                    <option value="3">Level 3</option>
                  </select>
                </div>
              )}

              {userError && (
                <p className="text-body-sm font-medium text-error" role="alert">
                  {userError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowAddUser(false)}
                  disabled={userSaving}
                  className="min-h-11 rounded-lg border border-line bg-surface-container-low px-4 py-2 text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={userSaving}
                  className="min-h-11 rounded-lg bg-primary px-5 py-2 text-label-lg font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60"
                >
                  {userSaving ? 'Creating…' : 'Create user'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Package Dialog */}
      {showAddPkg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-pkg-title"
        >
          <div className="w-full max-w-md rounded-xl border border-line bg-sheet p-6 shadow-md">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="add-pkg-title" className="font-headline text-headline-sm font-semibold text-ink">
                Add package
              </h2>
              <button
                type="button"
                onClick={() => !pkgSaving && setShowAddPkg(false)}
                aria-label="Close dialog"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-ink-muted hover:bg-surface-container"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreatePackage} className="space-y-4">
              <div>
                <label htmlFor="p-code" className="mb-1 block text-label-md font-semibold text-ink">
                  Package code
                </label>
                <input
                  id="p-code"
                  type="text"
                  required
                  placeholder="e.g. PKG-3"
                  value={pCode}
                  onChange={(e) => setPCode(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md"
                />
              </div>
              <div>
                <label htmlFor="p-name" className="mb-1 block text-label-md font-semibold text-ink">
                  Package name
                </label>
                <input
                  id="p-name"
                  type="text"
                  required
                  placeholder="e.g. Eastern Corridor"
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md"
                />
              </div>

              {pkgError && (
                <p className="text-body-sm font-medium text-error" role="alert">
                  {pkgError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowAddPkg(false)}
                  disabled={pkgSaving}
                  className="min-h-11 rounded-lg border border-line bg-surface-container-low px-4 py-2 text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pkgSaving}
                  className="min-h-11 rounded-lg bg-primary px-5 py-2 text-label-lg font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60"
                >
                  {pkgSaving ? 'Adding…' : 'Add package'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Company Dialog */}
      {showAddCompany && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-company-title"
        >
          <div className="w-full max-w-md rounded-xl border border-line bg-sheet p-6 shadow-md">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="add-company-title" className="font-headline text-headline-sm font-semibold text-ink">
                Add company
              </h2>
              <button
                type="button"
                onClick={() => !companySaving && setShowAddCompany(false)}
                aria-label="Close dialog"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-ink-muted hover:bg-surface-container"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateCompany} className="space-y-4">
              <div>
                <label htmlFor="c-name" className="mb-1 block text-label-md font-semibold text-ink">
                  Company name
                </label>
                <input
                  id="c-name"
                  type="text"
                  required
                  placeholder="e.g. Horizon Civil Works Ltd"
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md"
                />
              </div>

              {companyError && (
                <p className="text-body-sm font-medium text-error" role="alert">
                  {companyError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowAddCompany(false)}
                  disabled={companySaving}
                  className="min-h-11 rounded-lg border border-line bg-surface-container-low px-4 py-2 text-label-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={companySaving}
                  className="min-h-11 rounded-lg bg-primary px-5 py-2 text-label-lg font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60"
                >
                  {companySaving ? 'Adding…' : 'Add company'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
