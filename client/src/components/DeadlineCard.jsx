import { Clock, PauseCircle, AlertTriangle } from 'lucide-react';
import { formatIstDateTime } from '../lib/api.js';

export function DeadlineCard({ grievance, clockNowIso }) {
  const {
    originalDueAt,
    currentDueAt,
    disputeUntil,
    status,
    isOverdue,
    isPaused,
    timeLeftText
  } = grievance;

  const shifted =
    originalDueAt &&
    currentDueAt &&
    new Date(originalDueAt).getTime() !== new Date(currentDueAt).getTime();

  let barColor = 'bg-primary';
  let barWidth = '60%';
  if (status === 'Closed') {
    barColor = 'bg-outline-variant';
    barWidth = '100%';
  } else if (isOverdue) {
    barColor = 'bg-error';
    barWidth = '100%';
  } else if (isPaused) {
    barColor = 'bg-tertiary';
    barWidth = '50%';
  } else if (status === 'Resolved') {
    barColor = 'bg-secondary';
    barWidth = '85%';
  }

  return (
    <section
      aria-label="Deadline clock"
      className="rounded-lg border border-line bg-sheet p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-headline text-headline-sm text-ink">
          <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
          Deadline clock
        </h2>
        <span
          className={`text-label-lg ${
            isOverdue
              ? 'text-error'
              : isPaused
                ? 'text-tertiary'
                : 'text-primary'
          }`}
        >
          {timeLeftText}
        </span>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-container-high">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: barWidth }}
        />
      </div>

      {isPaused && (
        <div className="mt-3 flex items-center gap-2 rounded-md border border-tertiary/40 bg-tertiary-light px-3 py-2 text-body-sm text-on-tertiary-container">
          <PauseCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Deadline clock is paused while awaiting your reply.</span>
        </div>
      )}

      {isOverdue && status !== 'Closed' && (
        <div className="mt-3 flex items-center gap-2 rounded-md border border-error/30 bg-error-light px-3 py-2 text-body-sm text-error">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>The current deadline has passed.</span>
        </div>
      )}

      <dl className="mt-4 grid grid-cols-1 gap-3 text-body-sm sm:grid-cols-2">
        <div className="rounded-md bg-surface-container-low px-3 py-2.5">
          <dt className="text-label-md text-ink-muted">Original deadline</dt>
          <dd className="mt-0.5 font-semibold text-ink">
            {formatIstDateTime(originalDueAt, clockNowIso)}
          </dd>
        </div>
        <div className="rounded-md bg-surface-container-low px-3 py-2.5">
          <dt className="text-label-md text-ink-muted">
            {status === 'Resolved' ? 'Accept / dispute until' : 'Current deadline'}
          </dt>
          <dd className={`mt-0.5 font-semibold ${shifted ? 'text-primary' : 'text-ink'}`}>
            {status === 'Resolved' && disputeUntil
              ? formatIstDateTime(disputeUntil, clockNowIso)
              : formatIstDateTime(currentDueAt, clockNowIso)}
          </dd>
        </div>
      </dl>
    </section>
  );
}
