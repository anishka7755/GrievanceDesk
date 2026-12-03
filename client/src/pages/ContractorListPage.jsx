import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Archive,
  ArrowRight,
  CheckCircle2,
  Clock,
  FilePlus2,
  PauseCircle,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { AppShell } from '../components/AppShell.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { BreachedMarker, LevelMarker, StatusChip } from '../components/Markers.jsx';
import { ConflictState, EmptyState, ErrorState, LoadingState } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ApiError, apiFetch, formatInr, formatIstDateTime } from '../lib/api.js';

const TILES = [
  {
    key: 'needs_reply',
    label: 'Needs your reply',
    icon: AlertCircle,
    badge: 'Action mandatory',
    iconColor: 'text-tertiary',
    badgeClass: 'bg-tertiary-fixed text-on-tertiary-fixed'
  },
  {
    key: 'confirm_resolution',
    label: 'Confirm resolution',
    icon: CheckCircle2,
    badge: 'Accept or dispute',
    iconColor: 'text-primary',
    badgeClass: 'bg-surface-container text-ink-muted'
  },
  {
    key: 'in_progress',
    label: 'In progress',
    icon: Clock,
    badge: 'With officers',
    iconColor: 'text-primary-container',
    badgeClass: 'bg-surface-container text-ink-muted'
  },
  {
    key: 'closed',
    label: 'Closed',
    icon: Archive,
    badge: 'Archived',
    iconColor: 'text-outline',
    badgeClass: 'bg-surface-container text-ink-muted'
  }
];

function getInitials(name) {
  if (!name) return 'GD';
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getLeftStripeClass(g) {
  if (g.status === 'Closed') return 'bg-outline-variant';
  if (g.isOverdue || g.breachedAt) return 'bg-error';
  if (g.status === 'Awaiting contractor') return 'bg-tertiary';
  if (g.status === 'Resolved') return 'bg-primary';
  return 'bg-primary-container';
}

export function ContractorListPage() {
  const { user, meta, handleApiError } = useAuth();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [conflictReason, setConflictReason] = useState('');

  const [acceptTarget, setAcceptTarget] = useState(null);
  const [disputeTarget, setDisputeTarget] = useState(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [acting, setActing] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError('');
    setConflictReason('');
    try {
      const params = new URLSearchParams();
      if (tab && tab !== 'all') params.set('tab', tab);
      if (q.trim()) params.set('q', q.trim());
      if (category) params.set('category', category);
      params.set('page', String(page));

      const res = await apiFetch(`/grievances?${params.toString()}`);
      setData(res);
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not load grievances.');
    } finally {
      setLoading(false);
    }
  }, [tab, q, category, page, handleApiError]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const toggleTab = (key) => {
    setTab((prev) => (prev === key ? 'all' : key));
    setPage(1);
  };

  const clearFilters = () => {
    setQ('');
    setCategory('');
    setTab('all');
    setPage(1);
  };

  const handleAccept = async () => {
    if (!acceptTarget) return;
    setActing(true);
    setError('');
    setConflictReason('');
    try {
      await apiFetch(`/grievances/${acceptTarget.id}/accept`, {
        method: 'POST',
        body: JSON.stringify({ version: acceptTarget.version })
      });
      setAcceptTarget(null);
      await loadList();
    } catch (err) {
      handleApiError(err);
      setAcceptTarget(null);
      if (err instanceof ApiError && err.status === 409) {
        setConflictReason(err.reason);
      } else {
        setError(err instanceof ApiError ? err.reason : 'Could not accept resolution.');
      }
    } finally {
      setActing(false);
    }
  };

  const handleDispute = async (e) => {
    e.preventDefault();
    if (!disputeTarget || !disputeReason.trim()) return;
    setActing(true);
    setError('');
    setConflictReason('');
    try {
      await apiFetch(`/grievances/${disputeTarget.id}/dispute`, {
        method: 'POST',
        body: JSON.stringify({
          version: disputeTarget.version,
          reason: disputeReason.trim()
        })
      });
      setDisputeTarget(null);
      setDisputeReason('');
      await loadList();
    } catch (err) {
      handleApiError(err);
      setDisputeTarget(null);
      if (err instanceof ApiError && err.status === 409) {
        setConflictReason(err.reason);
      } else {
        setError(err instanceof ApiError ? err.reason : 'Could not submit dispute.');
      }
    } finally {
      setActing(false);
    }
  };

  const tabCounts = data?.tabCounts || {};
  const grievances = data?.grievances || [];
  const totalCount = data?.totalCount ?? 0;
  const pageSize = data?.pageSize ?? 20;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const hasFilters = Boolean(q || category || tab !== 'all');
  const activeTileLabel = TILES.find((t) => t.key === tab)?.label || 'All grievances';
  const companyLabel = user?.companyName || user?.name || 'Contractor';

  return (
    <AppShell>
      <div className="flex flex-col gap-space-md">
        <div className="flex flex-wrap items-center justify-between gap-space-sm">
          <div>
            <h1 className="font-headline text-headline-lg text-ink">My grievances</h1>
            <p className="mt-0.5 text-body-md text-ink-muted">
              Track deadlines, reply to questions, and confirm resolutions.
            </p>
          </div>
          <Link
            to="/grievances/new"
            className="inline-flex min-h-12 items-center gap-space-sm rounded-lg bg-primary px-5 py-2.5 text-label-lg text-on-primary shadow-sm transition hover:bg-primary-container"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>Raise grievance</span>
          </Link>
        </div>

        <section
          aria-label="Company summary"
          className="flex flex-wrap items-center justify-between gap-space-sm rounded-xl border border-line bg-sheet px-space-md py-space-sm shadow-xs"
        >
          <div className="flex min-w-0 items-center gap-space-sm">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary font-headline text-label-md font-bold text-on-primary shadow-xs">
              {getInitials(companyLabel)}
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-headline text-headline-sm text-ink">
                {companyLabel}
              </span>
              {meta?.clockNowIso && (
                <span className="truncate text-body-sm text-ink-muted">
                  {formatIstDateTime(meta.clockNowIso, meta.clockNowIso)} IST
                </span>
              )}
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-secondary-container px-3 py-1 text-label-md text-on-secondary-container">
            {tabCounts.all ?? totalCount} total
          </span>
        </section>

        <section
          aria-label="Filter by status group"
          className="grid grid-cols-2 gap-space-sm lg:grid-cols-4"
        >
          {TILES.map((tile) => {
            const Icon = tile.icon;
            const active = tab === tile.key;
            const count = tabCounts[tile.key] ?? 0;
            const displayCount = String(count).padStart(2, '0');
            return (
              <button
                key={tile.key}
                type="button"
                onClick={() => toggleTab(tile.key)}
                aria-pressed={active}
                className={`flex min-h-24 flex-col justify-between rounded-xl border p-space-sm text-left shadow-xs transition sm:p-space-md ${
                  active
                    ? 'border-primary/40 bg-secondary-container text-on-secondary-container ring-2 ring-primary'
                    : 'border-line bg-sheet text-ink hover:bg-surface-container-low'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`truncate text-label-md uppercase tracking-wide ${
                      active ? 'font-bold text-primary' : 'text-ink-muted'
                    }`}
                  >
                    {tile.label}
                  </span>
                  <Icon className={`h-4 w-4 shrink-0 ${tile.iconColor}`} aria-hidden="true" />
                </div>
                <div className="mt-2 flex w-full items-baseline justify-between gap-2">
                  <span className="font-headline text-headline-md leading-none text-ink">
                    {displayCount}
                  </span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-label-sm ${tile.badgeClass}`}
                  >
                    {tile.badge}
                  </span>
                </div>
              </button>
            );
          })}
        </section>

        <section
          aria-label="Search and filter"
          className="flex flex-col gap-space-sm rounded-xl border border-line bg-sheet p-space-sm shadow-xs sm:p-space-md"
        >
          <div className="flex flex-col gap-space-sm sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search grievance or topic…"
                  aria-label="Search grievances"
                  className="min-h-11 w-full rounded-lg border border-line bg-surface-container-low py-2 pl-9 pr-3 text-body-sm text-ink placeholder:text-outline transition focus:border-primary focus:bg-sheet focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <button
                type="button"
                onClick={() => setFiltersOpen((prev) => !prev)}
                aria-expanded={filtersOpen}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-label-md transition sm:hidden ${
                  filtersOpen || category
                    ? 'border-primary bg-primary-light text-primary'
                    : 'border-line bg-surface-container-low text-ink'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>Filter{category ? ' (1)' : ''}</span>
              </button>
            </div>

            <div className={`${filtersOpen ? 'flex' : 'hidden'} flex-wrap items-center gap-space-sm sm:flex`}>
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by category"
                className="min-h-11 rounded-lg border border-line bg-surface-container-low px-3 py-2 text-label-md text-ink transition focus:border-primary focus:bg-sheet focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">All categories</option>
                {(meta?.categories || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-line bg-surface-container-low px-3 py-2 text-label-md text-ink-muted transition hover:bg-surface-container hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-body-sm text-ink-muted">
            <span>
              Filter active: <strong className="text-primary">{activeTileLabel}</strong>
            </span>
            <span>
              Showing <strong className="text-primary">{totalCount}</strong>{' '}
              {totalCount === 1 ? 'item' : 'items'}
            </span>
          </div>
        </section>

        {conflictReason && <ConflictState reason={conflictReason} onReload={loadList} />}

        <div className="flex flex-col gap-space-sm">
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
              const stripeClass = getLeftStripeClass(g);
              const needsReply = g.status === 'Awaiting contractor';
              const canConfirm = g.status === 'Resolved' && g.disputeWindowOpen;

              return (
                <article
                  key={g.id}
                  className={`relative flex flex-col gap-space-sm overflow-hidden rounded-xl border bg-sheet p-space-sm shadow-xs transition sm:p-space-md ${
                    needsReply
                      ? 'border-primary/30'
                      : g.status === 'Closed'
                        ? 'border-line opacity-90'
                        : 'border-line'
                  }`}
                >
                  <div className={`absolute bottom-0 left-0 top-0 w-1.5 ${stripeClass}`} />

                  <div className="flex flex-wrap items-start justify-between gap-2 pl-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        to={`/grievances/${g.id}`}
                        className="font-headline text-body-md font-bold tracking-tight text-primary hover:underline"
                      >
                        {g.number}
                      </Link>
                      <StatusChip status={g.status} />
                      <LevelMarker level={g.level} />
                      <BreachedMarker breachedAt={g.breachedAt} />
                      {g.isPaused && (
                        <span className="inline-flex items-center gap-1 rounded bg-surface-container px-2 py-0.5 text-label-sm text-ink-muted">
                          <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Clock paused</span>
                        </span>
                      )}
                      {amountText && (
                        <span className="rounded bg-surface-container px-2 py-0.5 font-mono text-label-sm text-ink-muted">
                          {amountText}
                        </span>
                      )}
                    </div>
                    <span
                      className={`shrink-0 text-label-md ${
                        g.isOverdue
                          ? 'text-error'
                          : g.isPaused
                            ? 'text-tertiary'
                            : 'text-primary'
                      }`}
                    >
                      {g.timeLeftText}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1 pl-2">
                    <div className="text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
                      {g.category} · {g.packageCode}
                      {g.reference ? ` · ${g.reference}` : ''}
                    </div>
                    <h2 className="font-headline text-headline-sm leading-snug text-ink">
                      <Link to={`/grievances/${g.id}`} className="hover:text-primary hover:underline">
                        {g.subject}
                      </Link>
                    </h2>
                    {g.description && (
                      <p className="line-clamp-2 text-body-sm text-ink-muted">{g.description}</p>
                    )}
                  </div>

                  {needsReply ? (
                    <div className="ml-2 flex flex-wrap items-center justify-between gap-space-sm rounded-lg border border-line bg-surface-container-low p-space-sm">
                      <div className="flex min-w-0 flex-1 items-center gap-2 text-body-sm text-ink">
                        <AlertCircle className="h-4 w-4 shrink-0 text-tertiary" aria-hidden="true" />
                        <span className="truncate">
                          <strong>NEXT:</strong> {g.nextText}
                        </span>
                      </div>
                      <Link
                        to={`/grievances/${g.id}`}
                        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-label-md text-on-primary shadow-xs transition hover:bg-primary-container"
                      >
                        <span>Reply</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </div>
                  ) : canConfirm ? (
                    <div className="ml-2 flex flex-wrap items-center justify-between gap-space-sm rounded-lg border border-line bg-surface-container-low p-space-sm">
                      <div className="flex min-w-0 flex-1 items-center gap-2 text-body-sm text-ink">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        <span className="truncate">
                          <strong>NEXT:</strong> {g.nextText}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDisputeReason('');
                            setDisputeTarget(g);
                          }}
                          className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface-container px-3 py-2 text-label-md text-ink transition hover:bg-surface-container-high"
                        >
                          Dispute
                        </button>
                        <button
                          type="button"
                          onClick={() => setAcceptTarget(g)}
                          className="inline-flex min-h-11 items-center rounded-lg bg-primary px-4 py-2 text-label-md text-on-primary shadow-xs transition hover:bg-primary-container"
                        >
                          Accept
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 pl-2 text-body-sm text-ink-muted">
                      <span>
                        {g.status === 'Closed'
                          ? 'Resolution accepted & closed'
                          : g.currentOfficerName
                            ? `Officer: ${g.currentOfficerName} (Level ${g.level})`
                            : `Level ${g.level} officer`}
                      </span>
                      {g.status !== 'Closed' && g.currentDueAt && (
                        <span
                          className={`font-semibold ${g.isOverdue ? 'text-error' : 'text-primary'}`}
                        >
                          Due {formatIstDateTime(g.currentDueAt, meta?.clockNowIso)}
                        </span>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
        </div>

        {!loading && !error && totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line pt-4">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-11 rounded-md border border-line bg-sheet px-4 py-2 text-label-lg text-ink disabled:opacity-40"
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
              className="min-h-11 rounded-md border border-line bg-sheet px-4 py-2 text-label-lg text-ink disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(acceptTarget)}
        title="Accept and close grievance?"
        onClose={() => setAcceptTarget(null)}
      >
        <p className="text-body-md text-ink-muted">
          Confirming this resolution marks <strong>{acceptTarget?.number}</strong> as Closed.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => setAcceptTarget(null)}
            className="min-h-11 rounded-md border border-line bg-surface-container-low px-4 py-2 text-label-lg text-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleAccept}
            disabled={acting}
            className="min-h-11 rounded-md bg-primary px-5 py-2 text-label-lg text-on-primary"
          >
            {acting ? 'Closing…' : 'Accept and close'}
          </button>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(disputeTarget)}
        title="Submit dispute"
        onClose={() => setDisputeTarget(null)}
      >
        <p className="text-body-md text-ink-muted">
          Disputing reopens <strong>{disputeTarget?.number}</strong> with the same officer and the
          system assigns a new deadline.
        </p>
        <form onSubmit={handleDispute} className="mt-4 space-y-4">
          <div>
            <label htmlFor="list-dispute-reason" className="block text-label-lg text-ink">
              Reason for dispute
            </label>
            <textarea
              id="list-dispute-reason"
              rows={4}
              required
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="Explain what remains unresolved"
              className="mt-1.5 w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => setDisputeTarget(null)}
              className="min-h-11 rounded-md border border-line bg-surface-container-low px-4 py-2 text-label-lg text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={acting || !disputeReason.trim()}
              className="min-h-11 rounded-md bg-error px-5 py-2 text-label-lg text-on-error disabled:opacity-50"
            >
              {acting ? 'Submitting…' : 'Submit dispute'}
            </button>
          </div>
        </form>
      </ConfirmDialog>
    </AppShell>
  );
}
