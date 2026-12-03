import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  FileWarning,
  Inbox,
  Loader2,
  Lock,
  RefreshCw,
  SearchX
} from 'lucide-react';

export function LoadingState({ message = 'Loading…' }) {
  return (
    <div
      className="flex flex-col items-center justify-center rounded-lg border border-line bg-sheet px-6 py-12 text-center"
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-7 w-7 animate-spin text-primary" aria-hidden="true" />
      <p className="mt-3 text-body-md text-ink-muted">{message}</p>
    </div>
  );
}

export function EmptyState({
  title = 'Nothing here yet',
  description = 'No records match your current view.',
  actionLabel,
  actionTo,
  onAction
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-line bg-sheet px-6 py-12 text-center">
      <Inbox className="h-8 w-8 text-ink-muted" aria-hidden="true" />
      <h2 className="mt-3 font-serif text-headline-sm text-ink">{title}</h2>
      <p className="mt-1 max-w-md text-body-md text-ink-muted">{description}</p>
      {actionLabel && actionTo && (
        <Link
          to={actionTo}
          className="mt-5 inline-flex min-h-[44px] items-center rounded-md bg-primary px-5 py-2.5 text-label-lg text-on-primary transition hover:bg-primary-container"
        >
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && !actionTo && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex min-h-[44px] items-center rounded-md border border-line bg-surface-container-low px-5 py-2.5 text-label-lg text-ink transition hover:bg-surface-container"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Could not load data',
  reason = 'Something went wrong while contacting the server.',
  onRetry
}) {
  return (
    <div
      className="rounded-lg border border-error/30 bg-error-light px-6 py-6 text-on-error-container"
      role="alert"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-error" aria-hidden="true" />
        <div className="flex-1">
          <h2 className="font-serif text-headline-sm text-ink">{title}</h2>
          <p className="mt-1 text-body-md text-ink-muted">{reason}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-md border border-error/40 bg-sheet px-4 py-2 text-label-lg text-error transition hover:bg-error-container/40"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function NotFoundState({
  backTo = '/grievances',
  backLabel = 'Back to grievances'
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-line bg-sheet px-6 py-12 text-center">
      <SearchX className="h-8 w-8 text-ink-muted" aria-hidden="true" />
      <h2 className="mt-3 font-serif text-headline-md text-ink">Record not found</h2>
      <p className="mt-1 max-w-md text-body-md text-ink-muted">
        This record does not exist or you do not have access to view it.
      </p>
      <Link
        to={backTo}
        className="mt-5 inline-flex min-h-[44px] items-center rounded-md bg-primary px-5 py-2.5 text-label-lg text-on-primary transition hover:bg-primary-container"
      >
        {backLabel}
      </Link>
    </div>
  );
}

export function ConflictState({ reason, onReload }) {
  return (
    <div
      className="rounded-lg border border-tertiary/40 bg-tertiary-light px-5 py-4"
      role="alert"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-tertiary" aria-hidden="true" />
        <div className="flex-1">
          <h3 className="font-serif text-headline-sm text-ink">Update could not be applied</h3>
          <p className="mt-1 text-body-md text-ink-muted">
            {reason || 'This grievance was updated or escalated while you were viewing it.'}
          </p>
          {onReload && (
            <button
              type="button"
              onClick={onReload}
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-4 py-2 text-label-lg text-on-primary transition hover:bg-primary-container"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Reload latest
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function SessionExpiredState() {
  return (
    <div className="mx-auto max-w-md rounded-lg border border-line bg-sheet px-6 py-8 text-center shadow-sm">
      <Lock className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
      <h2 className="mt-3 font-serif text-headline-md text-ink">Session expired</h2>
      <p className="mt-1 text-body-md text-ink-muted">
        Your session has ended. Sign in again to continue.
      </p>
      <Link
        to="/sign-in"
        className="mt-5 inline-flex min-h-[44px] items-center rounded-md bg-primary px-5 py-2.5 text-label-lg text-on-primary transition hover:bg-primary-container"
      >
        Sign in
      </Link>
    </div>
  );
}

export function UploadFailedState({ reason, maxUploadMb = 5 }) {
  return (
    <div
      className="rounded-lg border border-error/30 bg-error-light px-4 py-3 text-body-sm text-ink"
      role="alert"
    >
      <div className="flex items-start gap-2.5">
        <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden="true" />
        <div>
          <p className="font-semibold text-error">File upload failed</p>
          <p className="mt-0.5 text-ink-muted">
            {reason || `Upload PDF, JPG, or PNG files up to ${maxUploadMb} MB each.`}
          </p>
        </div>
      </div>
    </div>
  );
}
