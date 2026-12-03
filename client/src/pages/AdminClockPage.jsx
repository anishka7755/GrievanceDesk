import { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  FastForward,
  History,
  Info,
  RotateCcw,
  SkipForward,
  Trash2
} from 'lucide-react';
import { AdminTabs } from '../components/AdminTabs.jsx';
import { AppShell } from '../components/AppShell.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { ErrorState, LoadingState, NotFoundState } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatIstDateTime } from '../lib/api.js';

function toDatetimeLocalIst(iso) {
  if (!iso) return '2026-12-15T10:00';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '2026-12-15T10:00';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(d);
  const get = (t) => parts.find((p) => p.type === t)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

export function AdminClockPage() {
  const { meta, refreshAuth, handleApiError } = useAuth();
  const [clockState, setClockState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [inputValue, setInputValue] = useState('2026-12-15T10:00');
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState('');
  const [confirmResetData, setConfirmResetData] = useState(false);

  const loadClock = useCallback(async () => {
    if (!meta?.devMode) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/admin/clock');
      setClockState(res);
      setInputValue(toDatetimeLocalIst(res.clockAt));
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not load test clock.');
    } finally {
      setLoading(false);
    }
  }, [meta?.devMode, handleApiError]);

  useEffect(() => {
    loadClock();
  }, [loadClock]);

  if (!meta?.devMode) {
    return (
      <AppShell>
        <NotFoundState backTo="/admin/routing" backLabel="Back to admin" />
      </AppShell>
    );
  }

  const updateClock = async (payload) => {
    setBusy(true);
    setError('');
    setWarning('');
    try {
      const res = await apiFetch('/admin/clock', {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      if (res.warning) {
        setWarning(res.warning);
      }
      await Promise.all([loadClock(), refreshAuth()]);
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not update test clock.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetTime = (e) => {
    e.preventDefault();
    if (!inputValue) return;
    updateClock({ clockAt: `${inputValue}:00+05:30` });
  };

  const handleResetSampleData = async () => {
    setBusy(true);
    setError('');
    setWarning('');
    try {
      await apiFetch('/admin/clock/reset-sample-data', { method: 'POST', body: '{}' });
      setConfirmResetData(false);
      await Promise.all([loadClock(), refreshAuth()]);
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not reset sample data.');
      setConfirmResetData(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <AdminTabs />

      <div className="space-y-6">
        <div>
          <h1 className="font-headline text-headline-lg font-semibold text-primary">
            Test Clock
          </h1>
          <p className="mt-1 text-body-md text-on-surface-variant">
            Simulate project dates and observe automated deadline escalation in development mode.
          </p>
        </div>

        {loading && <LoadingState message="Loading test clock…" />}
        {!loading && error && <ErrorState message={error} onRetry={loadClock} />}

        {!loading && !error && clockState && (
          <>
            <section className="space-y-4 rounded-xl border border-line bg-surface-container-lowest p-5 shadow-xs">
              <div className="rounded-lg border border-line bg-surface-container-low p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
                    <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
                    Current Test Time
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary-container px-2.5 py-0.5 text-label-sm font-bold text-on-secondary-container">
                    {clockState.offsetSeconds !== 0 ? 'Simulating' : 'Real time'}
                  </span>
                </div>
                <p className="mt-2 font-headline text-headline-md font-semibold text-primary">
                  {formatIstDateTime(clockState.clockAt)} IST
                </p>
              </div>

              {warning && (
                <div
                  role="status"
                  className="rounded-lg border border-tertiary/40 bg-tertiary-fixed/70 p-3 text-body-sm font-medium text-on-tertiary-fixed"
                >
                  {warning}
                </div>
              )}

              <form onSubmit={handleSetTime} className="space-y-3">
                <div>
                  <label
                    htmlFor="simTimeInput"
                    className="mb-1.5 block text-label-sm font-semibold text-on-surface"
                  >
                    Select Simulation Date &amp; Time (IST)
                  </label>
                  <input
                    id="simTimeInput"
                    type="datetime-local"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    className="min-h-12 w-full rounded-lg border border-line bg-surface-container-low px-3 text-body-md text-on-surface"
                  />
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2 text-label-lg font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60"
                  >
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    <span>Set time</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateClock({ jumpDays: 1 })}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-line bg-surface-container-high px-4 py-2 text-label-lg font-semibold text-on-surface hover:bg-surface-container disabled:opacity-60"
                  >
                    <FastForward className="h-4 w-4" aria-hidden="true" />
                    <span>+1 day</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateClock({ jumpDays: 7 })}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-line bg-surface-container-high px-4 py-2 text-label-lg font-semibold text-on-surface hover:bg-surface-container disabled:opacity-60"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                    <span>+1 week</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateClock({ reset: true })}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-line bg-surface-container-low px-4 py-2 text-label-lg font-semibold text-on-surface hover:bg-surface-container disabled:opacity-60"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Back to real time</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmResetData(true)}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-error/30 bg-error-container/30 px-4 py-2 text-label-lg font-semibold text-error hover:bg-error-container/50 disabled:opacity-60"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Reset sample data</span>
                  </button>
                </div>
              </form>

              <div className="flex items-start gap-2.5 rounded-lg border border-tertiary/30 bg-tertiary-fixed/50 p-3 text-body-sm text-on-tertiary-fixed">
                <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <strong className="block font-semibold">Simulation Escalation Rule:</strong>
                  One jump moves each overdue grievance up one level. Jump again for the next level.
                </div>
              </div>
            </section>

            {/* Recent System Events */}
            <section className="rounded-xl border border-line bg-surface-container-lowest p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
                <div className="flex items-center gap-2">
                  <History className="h-5 w-5 text-primary" aria-hidden="true" />
                  <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
                    Recent System Events
                  </h2>
                </div>
                <span className="text-label-sm text-on-surface-variant">
                  Newest first by real time
                </span>
              </div>

              {(!clockState.recentEvents || clockState.recentEvents.length === 0) ? (
                <p className="py-4 text-body-sm text-on-surface-variant">
                  No audit events recorded yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {clockState.recentEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-col gap-1 rounded-lg border border-line bg-surface-container-low p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-label-md font-semibold text-on-surface">
                          {ev.action} · <span className="text-on-surface-variant">{ev.actorName}</span>
                        </p>
                        <p className="text-body-sm text-on-surface-variant">
                          Entity: {ev.entity} #{ev.entityId} · Business time:{' '}
                          {formatIstDateTime(ev.clockAt)}
                        </p>
                      </div>
                      <span className="shrink-0 text-label-sm text-on-surface-variant">
                        {formatIstDateTime(ev.recordedAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmResetData}
        title="Reset sample data?"
        description="This clears all grievances, messages, and notifications, and resets the test clock to real time. Reference users, packages, routing rules, and holidays are kept."
        confirmLabel="Reset sample data"
        danger
        busy={busy}
        onCancel={() => setConfirmResetData(false)}
        onConfirm={handleResetSampleData}
      />
    </AppShell>
  );
}
