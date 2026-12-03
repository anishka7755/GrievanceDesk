import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FilePlus2,
  FolderOpen,
  MessageSquareWarning
} from 'lucide-react';
import { AppShell } from '../components/AppShell.jsx';
import { BreachedMarker, LevelMarker, StatusChip } from '../components/Markers.jsx';
import { SearchBox } from '../components/SearchBox.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatInr } from '../lib/api.js';

const TILES = [
  {
    key: 'needs_reply',
    label: 'Needs your reply',
    icon: MessageSquareWarning,
    accent: 'border-tertiary/40 bg-tertiary-light/60'
  },
  {
    key: 'confirm_resolution',
    label: 'Confirm resolution',
    icon: CheckCircle2,
    accent: 'border-primary/30 bg-primary-light/60'
  },
  {
    key: 'in_progress',
    label: 'In progress',
    icon: Clock,
    accent: 'border-line bg-sheet'
  },
  {
    key: 'closed',
    label: 'Closed',
    icon: FolderOpen,
    accent: 'border-line bg-surface-container-low'
  }
];

export function ContractorListPage() {
  const { meta, handleApiError } = useAuth();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [packageId, setPackageId] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (tab && tab !== 'all') params.set('tab', tab);
      if (q.trim()) params.set('q', q.trim());
      if (status) params.set('status', status);
      if (category) params.set('category', category);
      if (packageId) params.set('packageId', packageId);
      params.set('page', String(page));

      const res = await apiFetch(`/grievances?${params.toString()}`);
      setData(res);
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not load grievances.');
    } finally {
      setLoading(false);
    }
  }, [tab, q, status, category, packageId, page, handleApiError]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const toggleTab = (key) => {
    setTab((prev) => (prev === key ? 'all' : key));
    setPage(1);
  };

  const clearFilters = () => {
    setQ('');
    setStatus('');
    setCategory('');
    setPackageId('');
    setTab('all');
    setPage(1);
  };

  const tabCounts = data?.tabCounts || {};
  const grievances = data?.grievances || [];
  const totalCount = data?.totalCount ?? 0;
  const pageSize = data?.pageSize ?? 20;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-headline-lg text-ink">My grievances</h1>
          <p className="mt-1 text-body-md text-ink-muted">
            Track deadlines, reply to questions, and confirm resolutions.
          </p>
        </div>
        <Link
          to="/grievances/new"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-label-lg text-on-primary transition hover:bg-primary-container"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span>Raise grievance</span>
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TILES.map((tile) => {
          const Icon = tile.icon;
          const active = tab === tile.key;
          const count = tabCounts[tile.key] ?? 0;
          return (
            <button
              key={tile.key}
              type="button"
              onClick={() => toggleTab(tile.key)}
              aria-pressed={active}
              className={`flex min-h-[88px] flex-col justify-between rounded-lg border p-4 text-left transition ${
                active
                  ? 'border-primary ring-2 ring-primary/25 ' + tile.accent
                  : tile.accent + ' hover:border-primary/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-label-lg text-ink">{tile.label}</span>
                <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              </div>
              <span className="mt-2 font-serif text-headline-md text-ink">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        <SearchBox
          q={q}
          onQChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          status={status}
          onStatusChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          category={category}
          onCategoryChange={(v) => {
            setCategory(v);
            setPage(1);
          }}
          packageId={packageId}
          onPackageIdChange={(v) => {
            setPackageId(v);
            setPage(1);
          }}
          categories={meta?.categories || []}
          packages={meta?.packages || []}
          onClear={clearFilters}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-body-sm text-ink-muted">
        <span>
          {loading
            ? 'Loading grievances…'
            : `${totalCount} ${totalCount === 1 ? 'grievance' : 'grievances'}${
                tab !== 'all' ? ` in "${TILES.find((t) => t.key === tab)?.label || tab}"` : ''
              }`}
        </span>
        {tab !== 'all' && (
          <button
            type="button"
            onClick={() => setTab('all')}
            className="min-h-[44px] px-2 text-label-md text-primary hover:underline"
          >
            Show all ({tabCounts.all ?? totalCount})
          </button>
        )}
      </div>

      <div className="mt-3 space-y-3">
        {loading && <LoadingState message="Loading your grievances…" />}
        {!loading && error && <ErrorState reason={error} onRetry={loadList} />}
        {!loading && !error && grievances.length === 0 && (
          <EmptyState
            title="No grievances found"
            description={
              tabCounts.all === 0
                ? 'You have not raised any grievances yet.'
                : 'Try clearing your search or filter selections.'
            }
            actionLabel={tabCounts.all === 0 ? 'Raise grievance' : 'Clear filters'}
            actionTo={tabCounts.all === 0 ? '/grievances/new' : undefined}
            onAction={tabCounts.all === 0 ? undefined : clearFilters}
          />
        )}

        {!loading &&
          !error &&
          grievances.map((g) => {
            const amountText = formatInr(g.amount);
            return (
              <Link
                key={g.id}
                to={`/grievances/${g.id}`}
                className="block rounded-lg border border-line bg-sheet p-5 transition hover:border-primary/60 hover:shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-label-lg text-ink-muted">{g.number}</span>
                    <StatusChip status={g.status} />
                    <LevelMarker level={g.level} />
                    <BreachedMarker breachedAt={g.breachedAt} />
                  </div>
                  <span
                    className={`text-label-lg ${
                      g.isOverdue ? 'text-error' : g.isPaused ? 'text-tertiary' : 'text-primary'
                    }`}
                  >
                    {g.timeLeftText}
                  </span>
                </div>

                <h2 className="mt-2.5 font-serif text-headline-sm text-ink">{g.subject}</h2>

                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-body-sm text-ink-muted">
                  <span>
                    {g.packageCode} — {g.packageName}
                  </span>
                  <span className="capitalize">{g.category}</span>
                  {amountText && <span>{amountText}</span>}
                </div>

                <p className="mt-3 text-body-sm text-ink">
                  <strong className="font-semibold">Next:</strong> {g.nextText}
                </p>
              </Link>
            );
          })}
      </div>

      {!loading && !error && totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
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
