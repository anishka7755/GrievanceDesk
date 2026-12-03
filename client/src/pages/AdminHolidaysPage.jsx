import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2
} from 'lucide-react';
import { AdminTabs } from '../components/AdminTabs.jsx';
import { AppShell } from '../components/AppShell.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { ErrorState, LoadingState } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatIstDate } from '../lib/api.js';

function getInitialMonth(clockNowIso) {
  if (clockNowIso && clockNowIso.length >= 7) {
    return clockNowIso.slice(0, 7);
  }
  return '2026-12';
}

function getTodayIstDate(clockNowIso) {
  if (!clockNowIso) return null;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(clockNowIso));
}

function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(d);
}

export function AdminHolidaysPage() {
  const { meta, handleApiError } = useAuth();
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedMonth, setSelectedMonth] = useState(() => getInitialMonth(meta?.clockNowIso));
  const [newDate, setNewDate] = useState(`${getInitialMonth(meta?.clockNowIso)}-28`);
  const [newName, setNewName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [removingHoliday, setRemovingHoliday] = useState(null);
  const [removing, setRemoving] = useState(false);

  const todayIst = useMemo(() => getTodayIstDate(meta?.clockNowIso), [meta?.clockNowIso]);

  const loadHolidays = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/admin/holidays');
      setHolidays(res.holidays || []);
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not load holidays.');
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    loadHolidays();
  }, [loadHolidays]);

  const monthData = useMemo(() => {
    const [year, month] = selectedMonth.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const firstDayOfWeek = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0=Sun..6=Sat

    const holidayByDate = new Map(holidays.map((h) => [h.date, h]));
    const monthHolidays = holidays.filter((h) => h.date.startsWith(`${selectedMonth}-`));

    let sundays = 0;
    let secondFourthSats = 0;
    let projectHolidays = 0;
    let totalOff = 0;

    const cells = [];
    for (let i = 0; i < firstDayOfWeek; i += 1) {
      cells.push({ empty: true, key: `empty-${i}` });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateStr = `${selectedMonth}-${String(day).padStart(2, '0')}`;
      const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
      const holiday = holidayByDate.get(dateStr) || null;
      const isSunday = dow === 0;
      const satIndex = dow === 6 ? Math.floor((day - 1) / 7) + 1 : 0;
      const isOffSat = dow === 6 && (satIndex === 2 || satIndex === 4);

      if (isSunday) sundays += 1;
      if (isOffSat) secondFourthSats += 1;
      if (holiday) projectHolidays += 1;

      const isOff = isSunday || isOffSat || Boolean(holiday);
      if (isOff) totalOff += 1;

      cells.push({
        empty: false,
        key: dateStr,
        day,
        dateStr,
        isSunday,
        isOffSat,
        holiday,
        isOff,
        isToday: dateStr === todayIst
      });
    }

    return {
      daysInMonth,
      sundays,
      secondFourthSats,
      projectHolidays,
      totalOff,
      workingDays: daysInMonth - totalOff,
      monthHolidays,
      cells
    };
  }, [selectedMonth, holidays, todayIst]);

  const handleAddHoliday = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError('');
    try {
      await apiFetch('/admin/holidays', {
        method: 'POST',
        body: JSON.stringify({ date: newDate, name: newName })
      });
      setNewName('');
      if (newDate.slice(0, 7) !== selectedMonth) {
        setSelectedMonth(newDate.slice(0, 7));
      }
      await loadHolidays();
    } catch (err) {
      handleApiError(err);
      setFormError(err.reason || 'Could not add holiday.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removingHoliday) return;
    setRemoving(true);
    try {
      await apiFetch(`/admin/holidays/${removingHoliday.id}`, { method: 'DELETE' });
      setRemovingHoliday(null);
      await loadHolidays();
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not remove holiday.');
      setRemovingHoliday(null);
    } finally {
      setRemoving(false);
    }
  };

  const monthLabel = formatMonthLabel(selectedMonth);

  return (
    <AppShell>
      <AdminTabs />

      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-label-sm font-bold uppercase tracking-widest text-primary">
              Calendar Administration
            </p>
            <h1 className="mt-1 font-headline text-headline-lg font-semibold text-on-surface">
              Holidays &amp; Working Days
            </h1>
            <p className="mt-1 text-body-md text-on-surface-variant">
              Configure project holidays and review the working-day schedule for {monthLabel}.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonth(m, -1))}
              aria-label="Previous month"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-line bg-surface-container-low text-on-surface hover:bg-surface-container"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface-container-lowest px-4 text-label-lg font-semibold text-on-surface">
              <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{monthLabel}</span>
            </span>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonth(m, 1))}
              aria-label="Next month"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-line bg-surface-container-low text-on-surface hover:bg-surface-container"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {loading && <LoadingState message="Loading holiday calendar…" />}
        {!loading && error && <ErrorState message={error} onRetry={loadHolidays} />}

        {!loading && !error && (
          <>
            {/* 6-tile Monthly Time Breakdown */}
            <section className="rounded-2xl border border-line bg-surface-container-lowest p-5 shadow-xs sm:p-6">
              <h2 className="mb-4 border-b border-line pb-3 font-headline text-headline-sm font-semibold text-on-surface">
                {monthLabel} Breakdown
              </h2>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl border border-line bg-surface-container-low p-4">
                  <span className="text-label-sm font-semibold uppercase tracking-wider text-on-surface-variant">
                    Total Days
                  </span>
                  <p className="mt-1 font-headline text-headline-md font-bold text-on-surface">
                    {monthData.daysInMonth}
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-surface-container-low p-4">
                  <span className="text-label-sm font-semibold uppercase tracking-wider text-on-surface-variant">
                    Sundays
                  </span>
                  <p className="mt-1 font-headline text-headline-md font-bold text-on-surface">
                    {monthData.sundays}
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-surface-container-low p-4">
                  <span className="text-label-sm font-semibold uppercase tracking-wider text-on-surface-variant">
                    2nd &amp; 4th Sat
                  </span>
                  <p className="mt-1 font-headline text-headline-md font-bold text-on-surface">
                    {monthData.secondFourthSats}
                  </p>
                </div>
                <div className="rounded-xl border border-tertiary/30 bg-tertiary-fixed/50 p-4">
                  <span className="text-label-sm font-semibold uppercase tracking-wider text-on-tertiary-fixed">
                    Project Holidays
                  </span>
                  <p className="mt-1 font-headline text-headline-md font-bold text-on-tertiary-fixed">
                    {monthData.projectHolidays}
                  </p>
                </div>
                <div className="rounded-xl border border-error/25 bg-error-container/40 p-4">
                  <span className="text-label-sm font-semibold uppercase tracking-wider text-error">
                    Total Off Days
                  </span>
                  <p className="mt-1 font-headline text-headline-md font-bold text-error">
                    {monthData.totalOff}
                  </p>
                </div>
                <div className="rounded-xl border border-primary/30 bg-primary-light/60 p-4">
                  <span className="text-label-sm font-bold uppercase tracking-wider text-primary">
                    Working Days
                  </span>
                  <p className="mt-1 font-headline text-headline-md font-bold text-primary">
                    {monthData.workingDays}
                  </p>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Holiday list + Add form */}
              <section className="space-y-4 lg:col-span-7">
                <div className="rounded-2xl border border-line bg-surface-container-lowest p-5 shadow-xs sm:p-6">
                  <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
                    <div>
                      <h2 className="font-headline text-headline-sm font-semibold text-on-surface">
                        {monthLabel} Holidays
                      </h2>
                      <p className="text-body-sm text-on-surface-variant">
                        Scheduled closures skipped by working-day deadlines.
                      </p>
                    </div>
                    <span className="rounded-full bg-surface-container px-3 py-1 text-label-sm font-semibold text-on-surface">
                      {monthData.monthHolidays.length}{' '}
                      {monthData.monthHolidays.length === 1 ? 'Holiday' : 'Holidays'}
                    </span>
                  </div>

                  {monthData.monthHolidays.length === 0 ? (
                    <p className="py-4 text-body-sm text-on-surface-variant">
                      No project holidays scheduled in {monthLabel}.
                    </p>
                  ) : (
                    <>
                      <div className="hidden overflow-x-auto sm:block">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-line text-label-sm uppercase tracking-wider text-on-surface-variant">
                              <th className="px-3 py-2.5">Date</th>
                              <th className="px-3 py-2.5">Holiday</th>
                              <th className="px-3 py-2.5 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-surface-container">
                            {monthData.monthHolidays.map((h) => (
                              <tr key={h.id}>
                                <td className="whitespace-nowrap px-3 py-3 font-semibold text-on-surface">
                                  {formatIstDate(h.date, meta?.clockNowIso)}
                                </td>
                                <td className="px-3 py-3 text-on-surface">{h.name}</td>
                                <td className="px-3 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setRemovingHoliday(h)}
                                    className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 py-1.5 text-label-md font-semibold text-error hover:bg-error-container/40"
                                  >
                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                    <span>Remove</span>
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="space-y-2 sm:hidden">
                        {monthData.monthHolidays.map((h) => (
                          <div
                            key={h.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-container-low p-3"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-on-surface">
                                {formatIstDate(h.date, meta?.clockNowIso)}
                              </p>
                              <p className="truncate text-body-sm text-on-surface-variant">{h.name}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setRemovingHoliday(h)}
                              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-label-md font-semibold text-error hover:bg-error-container/40"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              <span>Remove</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {/* Add Holiday Form */}
                  <div className="mt-5 rounded-xl border border-line bg-surface-container-low p-4">
                    <h3 className="mb-3 font-headline text-headline-sm font-semibold text-on-surface">
                      Add Project Holiday
                    </h3>
                    <form onSubmit={handleAddHoliday} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-4">
                        <label
                          htmlFor="holidayDate"
                          className="mb-1 block text-label-sm font-semibold text-on-surface-variant"
                        >
                          Date
                        </label>
                        <input
                          id="holidayDate"
                          type="date"
                          required
                          value={newDate}
                          onChange={(e) => setNewDate(e.target.value)}
                          className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-sm text-on-surface"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label
                          htmlFor="holidayName"
                          className="mb-1 block text-label-sm font-semibold text-on-surface-variant"
                        >
                          Name / Description
                        </label>
                        <input
                          id="holidayName"
                          type="text"
                          required
                          placeholder="e.g. State Holiday"
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          className="min-h-11 w-full rounded-lg border border-line bg-surface-container-lowest px-3 text-body-sm text-on-surface"
                        />
                      </div>
                      <div className="flex items-end sm:col-span-3">
                        <button
                          type="submit"
                          disabled={submitting}
                          className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-label-md font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                          <span>{submitting ? 'Adding…' : 'Add'}</span>
                        </button>
                      </div>
                    </form>
                    {formError && (
                      <p className="mt-2 text-body-sm font-medium text-error" role="alert">
                        {formError}
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-line bg-surface-container p-4 text-body-sm text-on-surface-variant">
                  <strong className="font-semibold text-on-surface">Working Day Rule:</strong>{' '}
                  Working days skip Sundays, the 2nd and 4th Saturdays, and project holidays.
                  Deadlines are calculated at 6:00 pm IST on working days.
                </div>
              </section>

              {/* Calendar Preview */}
              <section className="rounded-2xl border border-line bg-surface-container-lowest p-5 shadow-xs sm:p-6 lg:col-span-5">
                <h2 className="mb-1 font-headline text-headline-sm font-semibold text-on-surface">
                  {monthLabel} Calendar
                </h2>
                <p className="mb-4 text-body-sm text-on-surface-variant">
                  Working days vs Sundays, 2nd/4th Saturdays, and holidays.
                </p>

                <div className="rounded-xl border border-line bg-surface-container-low/50 p-3">
                  <div className="grid grid-cols-7 gap-1 border-b border-line pb-2 text-center text-label-sm font-bold text-on-surface-variant">
                    <span className="text-error">Su</span>
                    <span>Mo</span>
                    <span>Tu</span>
                    <span>We</span>
                    <span>Th</span>
                    <span>Fr</span>
                    <span>Sa</span>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 pt-2 text-center text-body-sm font-medium">
                    {monthData.cells.map((cell) => {
                      if (cell.empty) {
                        return <div key={cell.key} className="p-2" />;
                      }
                      let cls = 'bg-surface-container-lowest text-on-surface border border-line';
                      let title = 'Working day';
                      if (cell.holiday) {
                        cls = 'bg-tertiary-fixed text-on-tertiary-fixed border border-tertiary/40 font-bold';
                        title = cell.holiday.name;
                      } else if (cell.isSunday || cell.isOffSat) {
                        cls = 'bg-surface-container-high text-on-surface-variant border border-line line-through opacity-75';
                        title = cell.isSunday ? 'Sunday off' : '2nd/4th Saturday off';
                      }
                      if (cell.isToday) {
                        cls += ' ring-2 ring-primary';
                      }
                      return (
                        <div
                          key={cell.key}
                          title={title}
                          className={`flex flex-col items-center justify-center rounded-lg p-1.5 ${cls}`}
                        >
                          <span>{cell.day}</span>
                          {cell.isToday && (
                            <span className="text-label-sm font-bold uppercase text-primary">
                              Today
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(removingHoliday)}
        title="Remove holiday?"
        description={
          removingHoliday
            ? `Remove ${removingHoliday.name} (${formatIstDate(removingHoliday.date, meta?.clockNowIso)})? This does not change existing deadlines.`
            : ''
        }
        confirmLabel="Remove holiday"
        danger
        busy={removing}
        onCancel={() => setRemovingHoliday(null)}
        onConfirm={handleConfirmRemove}
      />
    </AppShell>
  );
}
