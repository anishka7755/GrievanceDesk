import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Clock,
  Eye,
  FolderOpen,
  Hourglass,
  ListChecks
} from 'lucide-react';
import { AppShell } from '../components/AppShell.jsx';
import { BreachedMarker, LevelMarker, StatusChip } from '../components/Markers.jsx';
import { SearchBox } from '../components/SearchBox.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatInr } from '../lib/api.js';

const QUEUE_TABS = [
  { key: 'all', label: 'All', icon: FolderOpen, countKey: 'all' },
  { key: 'overdue', label: 'Overdue', icon: AlertTriangle, countKey: 'overdue' },
  { key: 'due_today', label: 'Due today', icon: Clock, countKey: 'due_today' },
  { key: 'due_soon', label: 'Due soon', icon: Hourglass, countKey: 'due_soon' },
  { key: 'awaiting', label: 'Awaiting contractor', icon: ListChecks, countKey: 'awaiting' }
];

export function OfficerQueuePage() {
  const { user, meta, handleApiError } = useAuth();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [level, setLevel] = useState('');
  const [category, setCategory] = useState('');
  const [packageId, setPackageId] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (tab && tab !== 'all') params.set('tab', tab);
      if (q.trim()) params.set('q', q.trim());
      if (status) params.set('status', status);
      if (level) params.set('level', level);
      if (category) params.set('category', category);
      if (packageId) params.set('packageId', packageId);
      params.set('page', String(page));

      const res = await apiFetch(`/grievances?${params.toString()}`);
      setData(res);
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not load queue.');
    } finally {
      setLoading(false);
    }
  }, [tab, q, status, level, category, packageId, page, handleApiError]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const clearFilters = () => {
    setTab('all');
    setQ('');
    setStatus('');
    setLevel('');
    setCategory('');
    setPackageId('');
    setPage(1);
  };

  const tabCounts = data?.tabCounts || {};
  const grievances = data?.grievances || [];
  const totalCount = data?.totalCount ?? 0;
  const pageSize = data?.pageSize ?? 20;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const hasFilters = Boolean(q || status || level || category || packageId || tab !== 'all');

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-headline-lg text-ink">
            {user?.role === 'admin' ? 'All grievances' : 'Officer queue'}
          </h1>
          <p className="mt-1 text-body-md text-ink-muted">
            Prioritise overdue and due-today grievances, review threads, and record resolutions.
          </p>
        </div>
      </div>

      <section aria-label="Queue tabs" className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {QUEUE_TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          const count = tabCounts[t.countKey] ?? 0;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setPage(1);
              }}
              aria-pressed={active}
              className={`flex min-h-[44px] items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition ${
                active
                  ? 'border-primary bg-primary-light text-primary ring-1 ring-primary'
                  : 'border-line bg-sheet text-ink hover:bg-surface-container-low'
              }`}
            >
              <span className="inline-flex min-w-0 items-center gap-2 text-label-md">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.label}</span>
              </span>
              <span className="font-serif text-headline-sm font-semibold">{count}</span>
            </button>
          );
        })}
      </section>

      <div className="mt-5">
        <SearchBox
          value={q}
          onChange={(val) => {
            setQ(val);
            setPage(1);
          }}
          placeholder="Search by number, subject, company, or package…"
          onClear={hasFilters ? clearFilters : undefined}
          filters={[
            {
              id: 'queue-status',
              label: 'Status',
              value: status,
              onChange: (val) => {
                setStatus(val);
                setPage(1);
              },
              options: (meta?.statuses || []).map((s) => ({ value: s, label: s }))
            },
            {
              id: 'queue-level',
              label: 'Level',
              value: level,
              onChange: (val) => {
                setLevel(val);
                setPage(1);
              },
              options: [
                { value: '1', label: 'Level 1' },
                { value: '2', label: 'Level 2' },
                { value: '3', label: 'Level 3' }
              ]
            },
            {
              id: 'queue-category',
              label: 'Category',
              value: category,
              onChange: (val) => {
                setCategory(val);
                setPage(1);
              },
              options: (meta?.categories || []).map((c) => ({ value: c, label: c }))
            },
            {
              id: 'queue-package',
              label: 'Package',
              value: packageId,
              onChange: (val) => {
                setPackageId(val);
                setPage(1);
              },
              options: (meta?.packages || []).map((p) => ({
                value: String(p.id),
                label: `${p.code} — ${p.name}`
              }))
            }
          ]}
        />
      </div>

      <div className="mt-4 flex items-center justify-between text-body-sm text-ink-muted">
        <span>
          {totalCount === 1 ? '1 grievance' : `${totalCount} grievances`}
        </span>
        {totalPages > 1 && (
          <span>
            Page {page} of {totalPages}
          </span>
        )}
      </div>

      <div className="mt-3 space-y-3">
        {loading && <LoadingState message="Loading queue…" />}
        {!loading && error && <ErrorState message={error} onRetry={loadQueue} />}
        {!loading && !error && grievances.length === 0 && (
          <EmptyState
            title="No grievances in this view"
            body={
              hasFilters
                ? 'Try clearing or adjusting your search and filters.'
                : 'No grievances are assigned to you right now.'
            }
            actionLabel={hasFilters ? 'Clear filters' : undefined}
            onAction={hasFilters ? clearFilters : undefined}
          />
        )}

        {!loading &&
          !error &&
          grievances.map((g) => {
            const amountText = formatInr(g.amount);
            return (
              <article
                key={g.id}
                className="rounded-lg border border-line bg-sheet p-4 transition hover:border-primary/40"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-label-md text-ink-muted">{g.number}</span>
                      <StatusChip status={g.status} />
                      <LevelMarker level={g.level} />
                      <BreachedMarker breachedAt={g.breachedAt} />
                    </div>

                    <h2 className="font-serif text-headline-sm text-ink">
                      <Link to={`/queue/${g.id}`} className="hover:text-primary hover:underline">
                        {g.subject}
                      </Link>
                    </h2>

                    <p className="text-body-sm text-ink-muted">
                      {[g.companyName, g.packageCode, g.category, amountText]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-body-sm">
                      <span className={g.isOverdue ? 'font-semibold text-error' : 'font-semibold text-ink'}>
                        {g.timeLeftText}
                      </span>
                      <span className="text-ink-muted">
                        <strong className="text-ink">Next:</strong> {g.nextText}
                      </span>
                    </div>

                    {!g.canAct && g.cantActReason && (
                      <p className="text-body-sm text-ink-muted">
                        Read-only: {g.cantActReason}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center sm:pt-1">
                    {g.canAct ? (
                      <Link
                        to={`/queue/${g.id}`}
                        className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-primary px-4 py-2 text-label-lg text-on-primary transition hover:bg-primary-container sm:w-auto"
                      >
                        Open
                      </Link>
                    ) : (
                      <Link
                        to={`/queue/${g.id}`}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surface-container-low px-4 py-2 text-label-lg text-ink transition hover:bg-surface-container sm:w-auto"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        <span>View</span>
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
      </div>

      {!loading && !error && totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="min-h-[44px] rounded-md border border-line bg-sheet px-4 py-2 text-label-lg text-ink disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-body-sm text-ink-muted">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="min-h-[44px] rounded-md border border-line bg-sheet px-4 py-2 text-label-lg text-ink disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </AppShell>
  );
}
