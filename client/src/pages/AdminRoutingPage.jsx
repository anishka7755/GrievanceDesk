import { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit3, Grid, Info, X } from 'lucide-react';
import { AdminTabs } from '../components/AdminTabs.jsx';
import { AppShell } from '../components/AppShell.jsx';
import { ErrorState, LoadingState } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';

export function AdminRoutingPage() {
  const { handleApiError } = useAuth();
  const [rules, setRules] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingRule, setEditingRule] = useState(null);
  const [l1Id, setL1Id] = useState('');
  const [l2Id, setL2Id] = useState('');
  const [l3Id, setL3Id] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [routingRes, usersRes] = await Promise.all([
        apiFetch('/admin/routing'),
        apiFetch('/admin/users')
      ]);
      setRules(routingRes.rules || []);
      setUsers(usersRes.users || []);
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not load routing rules.');
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!editingRule) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !saving) setEditingRule(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editingRule, saving]);

  const officersByLevel = useMemo(() => {
    const active = users.filter((u) => u.active && u.role === 'officer');
    return {
      1: active.filter((u) => u.officerLevel === 1),
      2: active.filter((u) => u.officerLevel === 2),
      3: active.filter((u) => u.officerLevel === 3)
    };
  }, [users]);

  const packages = useMemo(() => {
    const map = new Map();
    for (const r of rules) {
      if (!map.has(r.packageId)) {
        map.set(r.packageId, { id: r.packageId, code: r.packageCode, name: r.packageName });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.id - b.id);
  }, [rules]);

  const categories = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const r of rules) {
      if (!seen.has(r.category)) {
        seen.add(r.category);
        list.push(r.category);
      }
    }
    return list;
  }, [rules]);

  const ruleMap = useMemo(() => {
    const map = new Map();
    for (const r of rules) {
      map.set(`${r.category}::${r.packageId}`, r);
    }
    return map;
  }, [rules]);

  const openEdit = (rule) => {
    setEditingRule(rule);
    setL1Id(String(rule.l1Id));
    setL2Id(String(rule.l2Id));
    setL3Id(String(rule.l3Id));
    setSaveError('');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editingRule) return;
    setSaving(true);
    setSaveError('');
    try {
      await apiFetch(`/admin/routing/${editingRule.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          l1Id: Number(l1Id),
          l2Id: Number(l2Id),
          l3Id: Number(l3Id)
        })
      });
      setStatusMessage(
        `Updated routing for ${editingRule.category} (${editingRule.packageCode}). Applies to new grievances only.`
      );
      setEditingRule(null);
      await loadData();
    } catch (err) {
      handleApiError(err);
      setSaveError(err.reason || 'Could not update routing rule.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <AdminTabs />

      <div className="space-y-6">
        <div>
          <h1 className="font-headline text-headline-lg font-semibold text-on-surface">
            Admin Routing &amp; Governance
          </h1>
          <p className="mt-1 max-w-3xl text-body-md text-on-surface-variant">
            Configure handling officers across project packages and grievance categories.
          </p>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-container-low p-4 text-on-surface">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <p className="text-body-md font-medium">
            Changes apply to new grievances only. Existing grievances keep their assigned officers.
          </p>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="rounded-xl border border-primary/30 bg-primary-light px-4 py-3 text-body-sm font-medium text-primary"
          >
            {statusMessage}
          </div>
        )}

        {loading && <LoadingState message="Loading routing matrix…" />}
        {!loading && error && <ErrorState message={error} onRetry={loadData} />}

        {!loading && !error && (
          <>
            {/* Desktop Matrix */}
            <section className="hidden overflow-hidden rounded-xl border border-line bg-surface-container-lowest shadow-xs md:block">
              <div className="flex items-center justify-between border-b border-line bg-surface-container-low px-4 py-3">
                <div className="flex items-center gap-2">
                  <Grid className="h-5 w-5 text-primary" aria-hidden="true" />
                  <h2 className="text-label-lg font-semibold text-on-surface">
                    Officer Routing Grid
                  </h2>
                </div>
                <div className="flex items-center gap-4 text-label-sm text-on-surface-variant">
                  <span>L1: Package Engineer</span>
                  <span>L2: Project Director</span>
                  <span>L3: Chief Engineer</span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-line bg-surface-container-high text-label-md uppercase tracking-wider text-on-surface">
                      <th className="px-4 py-3.5">Category</th>
                      {packages.map((pkg) => (
                        <th key={pkg.id} className="px-4 py-3.5">
                          <div>{pkg.code}</div>
                          <div className="text-label-sm font-normal normal-case text-on-surface-variant">
                            {pkg.name}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container">
                    {categories.map((cat) => (
                      <tr key={cat} className="hover:bg-surface-container-low/50">
                        <td className="px-4 py-4 align-top font-semibold capitalize text-on-surface">
                          {cat}
                        </td>
                        {packages.map((pkg) => {
                          const rule = ruleMap.get(`${cat}::${pkg.id}`);
                          if (!rule) {
                            return (
                              <td key={pkg.id} className="px-4 py-4 align-top text-body-sm text-on-surface-variant">
                                Not configured
                              </td>
                            );
                          }
                          return (
                            <td key={pkg.id} className="px-4 py-4 align-top">
                              <div className="space-y-1 text-body-sm">
                                <div>
                                  <span className="font-semibold text-primary">L1:</span> {rule.l1Name}
                                </div>
                                <div className="text-on-surface-variant">
                                  <span className="font-semibold text-secondary">L2:</span> {rule.l2Name}
                                </div>
                                <div className="text-on-surface-variant">
                                  <span className="font-semibold text-tertiary">L3:</span> {rule.l3Name}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => openEdit(rule)}
                                className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface-container-low px-3 py-1.5 text-label-md font-semibold text-primary transition hover:bg-surface-container"
                              >
                                <Edit3 className="h-4 w-4" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Mobile Stacked Cards */}
            <section className="space-y-4 md:hidden">
              {categories.map((cat) => (
                <div
                  key={cat}
                  className="rounded-xl border border-line bg-surface-container-lowest p-4 shadow-xs"
                >
                  <h2 className="mb-3 font-headline text-headline-sm font-semibold capitalize text-on-surface">
                    {cat}
                  </h2>
                  <div className="space-y-3">
                    {packages.map((pkg) => {
                      const rule = ruleMap.get(`${cat}::${pkg.id}`);
                      if (!rule) return null;
                      return (
                        <div
                          key={pkg.id}
                          className="rounded-lg border border-line bg-surface-container-low p-3"
                        >
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="font-mono text-label-md font-bold text-primary">
                              {pkg.code}
                            </span>
                            <button
                              type="button"
                              onClick={() => openEdit(rule)}
                              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-line bg-surface-container-lowest px-3 py-1.5 text-label-md font-semibold text-primary"
                            >
                              <Edit3 className="h-4 w-4" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          </div>
                          <div className="space-y-0.5 text-body-sm">
                            <p>
                              <strong className="text-primary">L1:</strong> {rule.l1Name}
                            </p>
                            <p className="text-on-surface-variant">
                              <strong className="text-secondary">L2:</strong> {rule.l2Name}
                            </p>
                            <p className="text-on-surface-variant">
                              <strong className="text-tertiary">L3:</strong> {rule.l3Name}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </section>
          </>
        )}
      </div>

      {editingRule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-routing-title"
        >
          <div className="w-full max-w-md rounded-xl border border-line bg-sheet p-6 shadow-md">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="edit-routing-title" className="font-headline text-headline-sm font-semibold text-ink">
                  Edit routing rule
                </h2>
                <p className="mt-1 text-body-sm capitalize text-on-surface-variant">
                  {editingRule.category} · {editingRule.packageCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setEditingRule(null)}
                aria-label="Close dialog"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-ink-muted hover:bg-surface-container"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label htmlFor="route-l1" className="mb-1 block text-label-md font-semibold text-ink">
                  Level 1 officer
                </label>
                <select
                  id="route-l1"
                  value={l1Id}
                  onChange={(e) => setL1Id(e.target.value)}
                  required
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md text-on-surface"
                >
                  {officersByLevel[1].map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="route-l2" className="mb-1 block text-label-md font-semibold text-ink">
                  Level 2 officer
                </label>
                <select
                  id="route-l2"
                  value={l2Id}
                  onChange={(e) => setL2Id(e.target.value)}
                  required
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md text-on-surface"
                >
                  {officersByLevel[2].map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="route-l3" className="mb-1 block text-label-md font-semibold text-ink">
                  Level 3 officer
                </label>
                <select
                  id="route-l3"
                  value={l3Id}
                  onChange={(e) => setL3Id(e.target.value)}
                  required
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-md text-on-surface"
                >
                  {officersByLevel[3].map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>

              {saveError && (
                <p className="text-body-sm font-medium text-error" role="alert">
                  {saveError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setEditingRule(null)}
                  disabled={saving}
                  className="min-h-11 rounded-lg border border-line bg-surface-container-low px-4 py-2 text-label-lg text-ink hover:bg-surface-container"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-11 rounded-lg bg-primary px-5 py-2 text-label-lg font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60"
                >
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
