import { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { formatIstDate } from '../lib/api.js';

export function WhyDeadline({ deadlineExplain, clockNowIso }) {
  const [open, setOpen] = useState(false);
  if (!deadlineExplain) return null;

  const { startDay, counted = [], skipped = [], paused = [] } = deadlineExplain;

  return (
    <div className="rounded-lg border border-line bg-sheet">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex min-h-[44px] w-full items-center justify-between px-5 py-3 text-left text-label-lg text-ink transition hover:bg-surface-container-low"
      >
        <span className="flex items-center gap-2">
          <Info className="h-4 w-4 text-primary" aria-hidden="true" />
          Why this deadline?
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-ink-muted" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 text-ink-muted" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="border-t border-line px-5 py-4 text-body-sm text-ink-muted">
          <p>
            Start working day (Day 0):{' '}
            <strong className="text-ink">{formatIstDate(startDay, clockNowIso)}</strong>
          </p>
          <p className="mt-1">
            Working days counted: <strong className="text-ink">{counted.length}</strong> (office
            hours end at 6:00 pm IST).
          </p>

          {skipped.length > 0 && (
            <div className="mt-3">
              <p className="text-label-md text-ink">Days skipped</p>
              <ul className="mt-1 space-y-1">
                {skipped.map((item) => (
                  <li key={item.date} className="flex justify-between gap-2">
                    <span>{formatIstDate(item.date, clockNowIso)}</span>
                    <span className="text-ink">{item.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {paused.length > 0 && (
            <div className="mt-3">
              <p className="text-label-md text-ink">Paused periods</p>
              <ul className="mt-1 space-y-1">
                {paused.map((p, idx) => (
                  <li key={`${p.start}-${idx}`}>
                    Paused from {formatIstDate(p.start, clockNowIso)}
                    {p.end ? ` to ${formatIstDate(p.end, clockNowIso)} (+${p.workingDays} working days)` : ' (active)'}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
