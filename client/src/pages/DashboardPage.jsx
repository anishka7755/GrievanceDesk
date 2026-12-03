import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BadgeCheck,
  Clock,
  FolderOpen,
  GitBranch,
  Layers,
  Search,
  Timer
} from 'lucide-react';
import { AppShell } from '../components/AppShell.jsx';
import { BreachedMarker, LevelMarker } from '../components/Markers.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../lib/api.js';

const CATEGORY_COLORS = ['#023a1b', '#566338', '#b9ac72', '#ba1a1a', '#695e2c', '#1f5130', '#414941'];

function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || 'OF';
}

export function DashboardPage() {
  const { handleApiError } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [fastFilter, setFastFilter] = useState('all'); // all | escalated | ageing15 | breached
  const [levelFilter, setLevelFilter] = useState(null); // 1 | 2 | 3 | null
  const [categoryFilter, setCategoryFilter] = useState('');
  const [ageBucketFilter, setAgeBucketFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/dashboard');
      setData(res);
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const resetFilters = () => {
    setFastFilter('all');
    setLevelFilter(null);
    setCategoryFilter('');
    setAgeBucketFilter('');
    setSearchQuery('');
  };

  const filteredGrievances = useMemo(() => {
    if (!data?.openGrievances) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.openGrievances.filter((g) => {
      if (fastFilter === 'escalated' && g.level <= 1) return false;
      if (fastFilter === 'ageing15' && g.workingDaysOpen <= 15) return false;
      if (fastFilter === 'breached' && !g.isBreached) return false;
      if (levelFilter !== null && g.level !== levelFilter) return false;
      if (categoryFilter && g.category !== categoryFilter) return false;
      if (ageBucketFilter && g.ageBucket !== ageBucketFilter) return false;
      if (q) {
        const hay = `${g.number} ${g.subject} ${g.category} ${g.currentOfficerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, fastFilter, levelFilter, categoryFilter, ageBucketFilter, searchQuery]);

  const donutSegments = useMemo(() => {
    if (!data?.byCategory?.length || !data?.summary?.totalOpen) return [];
    let offset = 0;
    return data.byCategory.map((item, idx) => {
      const pct = (item.count / data.summary.totalOpen) * 100;
      const seg = {
        ...item,
        color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
        dashArray: `${pct} ${100 - pct}`,
        dashOffset: -offset
      };
      offset += pct;
      return seg;
    });
  }, [data]);

  const activeFilterLabel = useMemo(() => {
    const parts = [];
    if (fastFilter === 'escalated') parts.push('Escalated');
    if (fastFilter === 'ageing15') parts.push('Ageing >15d');
    if (fastFilter === 'breached') parts.push('Breached');
    if (levelFilter !== null) parts.push(`Level ${levelFilter}`);
    if (categoryFilter) parts.push(categoryFilter);
    if (ageBucketFilter) parts.push(`${ageBucketFilter} wd`);
    if (parts.length === 0) return `All open (${filteredGrievances.length})`;
    return `${parts.join(' · ')} (${filteredGrievances.length})`;
  }, [fastFilter, levelFilter, categoryFilter, ageBucketFilter, filteredGrievances.length]);

  const totalOpen = data?.summary?.totalOpen ?? 0;

  return (
    <AppShell>
      {loading && <LoadingState message="Loading performance metrics…" />}
      {!loading && error && <ErrorState message={error} onRetry={loadDashboard} />}

      {!loading && !error && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="flex flex-col justify-between lg:col-span-8">
              <div>
                <p className="text-label-sm font-bold uppercase tracking-widest text-secondary">
                  Operational Oversight
                </p>
                <h1 className="mt-1 font-headline text-headline-lg font-semibold text-primary">
                  Performance
                </h1>
                <p className="mt-1 max-w-2xl text-body-md text-on-surface-variant">
                  Open grievances and deadlines across project packages. Working-day counts exclude
                  Sundays, 2nd and 4th Saturdays, project holidays, and contractor-reply pauses.
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="mr-1 text-label-sm font-semibold uppercase tracking-wider text-on-surface-variant">
                  Filter:
                </span>
                {[
                  { id: 'all', label: `All open (${data.summary.totalOpen})` },
                  { id: 'escalated', label: `Escalated (${data.summary.escalatedCount})` },
                  { id: 'ageing15', label: `Ageing >15d (${data.summary.ageingOver15Count})` },
                  { id: 'breached', label: `Breached (${data.summary.breachedCount})` }
                ].map((btn) => {
                  const active = fastFilter === btn.id;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => setFastFilter(btn.id)}
                      className={`min-h-11 rounded-full px-4 py-2 text-label-md font-semibold transition ${
                        active
                          ? 'bg-primary text-on-primary shadow-xs'
                          : 'border border-line bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-ink'
                      }`}
                    >
                      {btn.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-line bg-surface-container-lowest p-6 shadow-sm lg:col-span-4">
              <div>
                <span className="text-label-sm font-semibold uppercase tracking-widest text-on-surface-variant">
                  Average Resolution Time
                </span>
                <h2 className="mt-0.5 font-headline text-headline-sm font-bold text-primary">
                  Resolved grievances
                </h2>
              </div>
              <div className="my-4 flex items-baseline gap-2">
                <span className="font-headline text-display-lg font-bold text-primary">
                  {data.summary.avgResolutionWorkingDays !== null
                    ? data.summary.avgResolutionWorkingDays
                    : '—'}
                </span>
                <span className="text-label-lg text-on-surface-variant">
                  {data.summary.avgResolutionWorkingDays !== null ? 'working days' : 'no resolved yet'}
                </span>
              </div>
              <p className="text-label-sm text-on-surface-variant">
                Measured from grievance start date to resolution in working days.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* By Level */}
            <section className="flex flex-col justify-between rounded-xl border border-line bg-surface-container-lowest p-6 shadow-xs lg:col-span-5">
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-5 w-5 text-primary" aria-hidden="true" />
                    <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
                      Open Grievances by Level
                    </h2>
                  </div>
                  <span className="rounded-full bg-surface-container-high px-2.5 py-0.5 text-label-sm font-semibold text-on-surface-variant">
                    {totalOpen} Total Open
                  </span>
                </div>
                <p className="mb-4 text-body-sm text-on-surface-variant">
                  Escalation tiers. Grievances move up a level when deadlines pass.
                </p>

                <div className="space-y-3">
                  {data.byLevel.map((lvl) => {
                    const selected = levelFilter === lvl.level;
                    const barColor =
                      lvl.level === 1
                        ? 'bg-primary'
                        : lvl.level === 2
                          ? 'bg-secondary'
                          : 'bg-error';
                    return (
                      <button
                        key={lvl.level}
                        type="button"
                        onClick={() => setLevelFilter(selected ? null : lvl.level)}
                        className={`w-full rounded-lg border p-3 text-left transition ${
                          selected
                            ? 'border-primary bg-primary-light/40'
                            : 'border-transparent hover:bg-surface-container'
                        }`}
                      >
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded bg-surface-container-high text-label-sm font-bold text-on-surface">
                              {lvl.level}
                            </span>
                            <span className="text-label-lg font-semibold text-on-surface">
                              {lvl.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-headline text-headline-sm font-bold ${
                                lvl.level === 3 && lvl.count > 0 ? 'text-error' : 'text-primary'
                              }`}
                            >
                              {lvl.count}
                            </span>
                            <span className="text-label-sm text-on-surface-variant">open</span>
                          </div>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                          <div
                            className={`${barColor} h-full rounded-full transition-all duration-500`}
                            style={{ width: `${lvl.percent}%` }}
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-label-sm text-on-surface-variant">
                          <span>{lvl.percent}% of open</span>
                          <span className="font-medium text-primary">
                            {selected ? 'Clear filter' : `View ${lvl.count} grievances →`}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* By Category */}
            <section className="flex flex-col justify-between rounded-xl border border-line bg-surface-container-lowest p-6 shadow-xs lg:col-span-4">
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="h-5 w-5 text-primary" aria-hidden="true" />
                    <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
                      Open by Category
                    </h2>
                  </div>
                  <span className="text-label-sm font-semibold text-on-surface-variant">
                    {data.byCategory.length} Active
                  </span>
                </div>

                {totalOpen > 0 ? (
                  <>
                    <div className="my-4 flex items-center justify-center">
                      <div className="relative flex h-36 w-36 items-center justify-center">
                        <svg className="h-36 w-36 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                          <circle
                            cx="18"
                            cy="18"
                            r="15.915"
                            fill="transparent"
                            stroke="#f0eee7"
                            strokeWidth="4"
                          />
                          {donutSegments.map((seg) => (
                            <circle
                              key={seg.category}
                              cx="18"
                              cy="18"
                              r="15.915"
                              fill="transparent"
                              stroke={seg.color}
                              strokeDasharray={seg.dashArray}
                              strokeDashoffset={seg.dashOffset}
                              strokeWidth="4"
                            />
                          ))}
                        </svg>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                          <span className="font-headline text-headline-md font-bold text-primary">
                            {totalOpen}
                          </span>
                          <span className="text-label-sm uppercase tracking-wider text-on-surface-variant">
                            Open
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      {donutSegments.map((seg) => {
                        const selected = categoryFilter === seg.category;
                        return (
                          <button
                            key={seg.category}
                            type="button"
                            onClick={() => setCategoryFilter(selected ? '' : seg.category)}
                            className={`flex min-h-11 w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition ${
                              selected ? 'bg-primary-light/50' : 'hover:bg-surface-container'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className="h-3 w-3 shrink-0 rounded-full"
                                style={{ backgroundColor: seg.color }}
                              />
                              <span className="truncate text-body-sm font-medium capitalize text-on-surface">
                                {seg.category}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5 pl-2">
                              <span className="text-label-lg font-bold text-primary">
                                {seg.count}
                              </span>
                              <span className="text-label-sm text-on-surface-variant">
                                ({seg.percent}%)
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <p className="py-8 text-center text-body-sm text-on-surface-variant">
                    No open grievances right now.
                  </p>
                )}
              </div>
            </section>

            {/* Ageing Buckets */}
            <section className="flex flex-col justify-between rounded-xl border border-line bg-surface-container-lowest p-6 shadow-xs lg:col-span-3">
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Timer className="h-5 w-5 text-primary" aria-hidden="true" />
                    <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
                      Ageing Buckets
                    </h2>
                  </div>
                </div>
                <p className="mb-4 text-body-sm text-on-surface-variant">
                  Working days open since start date.
                </p>

                <div className="space-y-3">
                  {[
                    {
                      id: '0-7',
                      label: '0 to 7 working days',
                      bar: 'bg-primary',
                      text: 'text-primary',
                      bg: 'bg-surface-container-low'
                    },
                    {
                      id: '8-15',
                      label: '8 to 15 working days',
                      bar: 'bg-secondary',
                      text: 'text-secondary',
                      bg: 'bg-surface-container-low'
                    },
                    {
                      id: '16-30',
                      label: '16 to 30 working days',
                      bar: 'bg-tertiary',
                      text: 'text-tertiary',
                      bg: 'bg-surface-container-low'
                    },
                    {
                      id: '30+',
                      label: 'Over 30 working days',
                      bar: 'bg-error',
                      text: 'text-error',
                      bg: 'bg-error-container/30'
                    }
                  ].map((b) => {
                    const count = data.ageing[b.id] || 0;
                    const pct = totalOpen > 0 ? Math.round((count / totalOpen) * 100) : 0;
                    const selected = ageBucketFilter === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setAgeBucketFilter(selected ? '' : b.id)}
                        className={`w-full rounded-lg border p-3 text-left transition ${b.bg} ${
                          selected ? 'border-primary ring-1 ring-primary' : 'border-transparent hover:border-line'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-label-md font-medium text-on-surface">
                            {b.label}
                          </span>
                          <span className={`text-label-lg font-bold ${b.text}`}>
                            {count} {count === 1 ? 'grievance' : 'grievances'}
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                          <div
                            className={`${b.bar} h-full rounded-full transition-all duration-500`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {data.oldestGrievance && (
                <p className="mt-4 text-label-sm text-on-surface-variant">
                  Oldest open grievance:{' '}
                  <strong className="text-on-surface">
                    {data.oldestGrievance.number} ({data.oldestGrievance.workingDaysOpen} working days)
                  </strong>
                </p>
              )}
            </section>
          </div>

          {/* Breach Rate per Officer */}
          <section className="rounded-xl border border-line bg-surface-container-lowest p-6 shadow-xs">
            <div className="mb-4 flex flex-col justify-between gap-2 md:flex-row md:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <BadgeCheck className="h-5 w-5 text-primary" aria-hidden="true" />
                  <h2 className="font-headline text-headline-md font-semibold text-primary">
                    Breach Rate per Officer
                  </h2>
                </div>
                <p className="mt-1 text-body-sm text-on-surface-variant">
                  Episodes missed divided by episodes finished (met or missed). Lists every active officer.
                </p>
              </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-surface-container-low text-label-md uppercase tracking-wider text-on-surface-variant">
                    <th className="rounded-l px-4 py-3">Officer</th>
                    <th className="px-4 py-3">Level</th>
                    <th className="px-4 py-3 text-center">Open Assigned</th>
                    <th className="px-4 py-3 text-center">Missed Deadlines</th>
                    <th className="px-4 py-3 text-center">Finished Episodes</th>
                    <th className="rounded-r px-4 py-3 text-right">Breach Rate (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container text-body-md text-on-surface">
                  {data.officerPerformance.map((officer) => (
                    <tr key={officer.id} className="transition-colors hover:bg-surface-container-low/60">
                      <td className="px-4 py-3.5 font-semibold">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-container text-label-md font-bold text-on-primary-container">
                            {initials(officer.name)}
                          </span>
                          <span>{officer.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <LevelMarker level={officer.level} />
                      </td>
                      <td className="px-4 py-3.5 text-center font-medium">
                        {officer.openAssignedCount}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`rounded px-2 py-0.5 text-label-md font-bold ${
                            officer.missedCount > 0
                              ? 'bg-error-container/40 text-error'
                              : 'bg-surface-container text-on-surface-variant'
                          }`}
                        >
                          {officer.missedCount}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center font-medium">
                        {officer.finishedCount}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex flex-col items-end">
                          <span
                            className={`font-headline text-headline-sm font-bold leading-none ${
                              officer.breachRate > 0 ? 'text-error' : 'text-primary'
                            }`}
                          >
                            {officer.breachRate.toFixed(1)}%
                          </span>
                          <span className="mt-0.5 text-label-sm text-on-surface-variant">
                            {officer.missedCount} missed of {officer.finishedCount} finished
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="space-y-3 md:hidden">
              {data.officerPerformance.map((officer) => (
                <div
                  key={officer.id}
                  className="rounded-lg border border-line bg-surface-container-low p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-container text-label-sm font-bold text-on-primary-container">
                        {initials(officer.name)}
                      </span>
                      <span className="font-semibold text-on-surface">{officer.name}</span>
                    </div>
                    <LevelMarker level={officer.level} />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
                    <div>
                      <p className="text-label-sm text-on-surface-variant">Open</p>
                      <p className="font-semibold text-on-surface">{officer.openAssignedCount}</p>
                    </div>
                    <div>
                      <p className="text-label-sm text-on-surface-variant">Missed</p>
                      <p className={`font-semibold ${officer.missedCount > 0 ? 'text-error' : 'text-on-surface'}`}>
                        {officer.missedCount} / {officer.finishedCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-label-sm text-on-surface-variant">Breach rate</p>
                      <p className={`font-bold ${officer.breachRate > 0 ? 'text-error' : 'text-primary'}`}>
                        {officer.breachRate.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Filtered Open Grievances */}
          <section className="rounded-xl border border-line bg-surface-container-low p-5">
            <div className="mb-4 flex flex-col justify-between gap-3 md:flex-row md:items-center">
              <div className="flex flex-wrap items-center gap-2">
                <FolderOpen className="h-5 w-5 text-primary" aria-hidden="true" />
                <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
                  Open Grievances
                </h2>
                <span className="rounded bg-primary-container px-2.5 py-0.5 text-label-sm font-semibold text-on-primary-container">
                  {activeFilterLabel}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:w-64 sm:flex-initial">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search number, subject, officer…"
                    aria-label="Search open grievances"
                    className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest pl-9 pr-3 text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-11 rounded-lg border border-line bg-surface-container-highest px-4 py-2 text-label-md font-semibold text-on-surface transition hover:bg-surface-container"
                >
                  Reset
                </button>
              </div>
            </div>

            {filteredGrievances.length === 0 ? (
              <EmptyState
                title="No matching open grievances"
                description="Try clearing the active filter or search term."
                action={
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="min-h-11 rounded-lg bg-primary px-4 py-2 text-label-lg font-semibold text-on-primary"
                  >
                    Reset filters
                  </button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredGrievances.map((g) => (
                  <Link
                    key={g.id}
                    to={`/queue/${g.id}`}
                    className="group flex flex-col justify-between rounded-xl border border-line bg-surface-container-lowest p-4 shadow-xs transition hover:shadow-md"
                  >
                    <div>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-label-sm font-bold text-primary">
                          {g.number}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <LevelMarker level={g.level} />
                          {g.isBreached && <BreachedMarker />}
                        </div>
                      </div>
                      <h3 className="line-clamp-1 font-headline text-headline-sm font-semibold text-on-surface group-hover:text-primary">
                        {g.subject}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-body-sm text-on-surface-variant">
                        {g.description}
                      </p>
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-surface-container pt-2.5 text-label-sm">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          g.isOverdue ? 'text-error' : 'text-secondary'
                        }`}
                      >
                        {g.isOverdue ? (
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {g.workingDaysOpen} working days
                      </span>
                      <span className="truncate pl-2 text-on-surface-variant">
                        {g.currentOfficerName}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
