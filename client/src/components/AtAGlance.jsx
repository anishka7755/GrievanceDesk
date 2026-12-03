import { formatInr, formatIstDateTime } from '../lib/api.js';
import { BreachedMarker, LevelMarker, StatusChip } from './Markers.jsx';

export function AtAGlance({ grievance, clockNowIso, primaryAction }) {
  const formattedAmount = formatInr(grievance.amount);

  return (
    <section
      aria-label="At a glance"
      className="rounded-lg border border-line bg-sheet p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-label-lg text-ink-muted">{grievance.number}</span>
          <StatusChip status={grievance.status} />
          <LevelMarker level={grievance.level} />
          <BreachedMarker breachedAt={grievance.breachedAt} />
        </div>
        {primaryAction && (
          <button
            type="button"
            onClick={primaryAction.onClick}
            disabled={primaryAction.disabled}
            title={primaryAction.reason || undefined}
            className="hidden min-h-[44px] items-center rounded-md bg-primary px-5 py-2 text-label-lg text-on-primary transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50 md:inline-flex"
          >
            {primaryAction.label}
          </button>
        )}
      </div>

      <h1 className="mt-3 font-serif text-headline-md text-ink">{grievance.subject}</h1>

      <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-line pt-4 text-body-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-label-md text-ink-muted">What is this</dt>
          <dd className="mt-0.5 text-ink">
            {grievance.packageCode} — {grievance.category}
            {formattedAmount ? ` (${formattedAmount})` : ''}
          </dd>
        </div>
        <div>
          <dt className="text-label-md text-ink-muted">What is due</dt>
          <dd className="mt-0.5 font-semibold text-ink">
            {grievance.timeLeftText}
            {grievance.status !== 'Closed' && (
              <span className="block font-normal text-ink-muted">
                {grievance.status === 'Resolved' && grievance.disputeUntil
                  ? formatIstDateTime(grievance.disputeUntil, clockNowIso)
                  : formatIstDateTime(grievance.currentDueAt, clockNowIso)}
              </span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-label-md text-ink-muted">Who has it</dt>
          <dd className="mt-0.5 text-ink">
            {grievance.currentOfficerName
              ? `${grievance.currentOfficerName} (Level ${grievance.level})`
              : `Level ${grievance.level} officer`}
          </dd>
        </div>
        <div>
          <dt className="text-label-md text-ink-muted">What happens next</dt>
          <dd className="mt-0.5 font-semibold text-ink">{grievance.nextText}</dd>
        </div>
      </dl>
    </section>
  );
}
