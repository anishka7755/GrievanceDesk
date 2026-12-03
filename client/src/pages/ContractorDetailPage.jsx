import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Link2, RotateCcw, Send } from 'lucide-react';
import { AppShell } from '../components/AppShell.jsx';
import { AtAGlance } from '../components/AtAGlance.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { DeadlineCard } from '../components/DeadlineCard.jsx';
import {
  ConflictState,
  ErrorState,
  LoadingState,
  NotFoundState,
  UploadFailedState
} from '../components/States.jsx';
import { Timeline } from '../components/Timeline.jsx';
import { WhyDeadline } from '../components/WhyDeadline.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ApiError, apiFetch, formatInr, formatIstDateTime } from '../lib/api.js';

const STEPPER_STAGES = [
  'Submitted',
  'Acknowledged',
  'Under review',
  'Resolved',
  'Closed'
];

export function ContractorDetailPage() {
  const { id } = useParams();
  const { meta, handleApiError } = useAuth();
  const maxUploadMb = meta?.uploadLimits?.maxUploadMb ?? 5;

  const [grievance, setGrievance] = useState(null);
  const [messages, setMessages] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [conflictReason, setConflictReason] = useState('');

  const [replyText, setReplyText] = useState('');
  const [replyFile, setReplyFile] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [acting, setActing] = useState(false);

  const [acceptOpen, setAcceptOpen] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setError('');
    setConflictReason('');
    try {
      const [detailRes, msgRes, attRes] = await Promise.all([
        apiFetch(`/grievances/${id}`),
        apiFetch(`/grievances/${id}/messages`),
        apiFetch(`/grievances/${id}/attachments`)
      ]);
      setGrievance(detailRes.grievance);
      setMessages(msgRes.messages || []);
      setAttachments(attRes.attachments || []);
    } catch (err) {
      handleApiError(err);
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setError(err.reason || 'Could not load grievance details.');
      }
    } finally {
      setLoading(false);
    }
  }, [id, handleApiError]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleActionError = (err) => {
    handleApiError(err);
    if (err instanceof ApiError && err.status === 409) {
      setConflictReason(err.reason);
    } else {
      setError(err instanceof ApiError ? err.reason : 'Action failed.');
    }
  };

  const handleReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !grievance) return;
    setActing(true);
    setError('');
    setUploadError('');
    setConflictReason('');

    try {
      await apiFetch(`/grievances/${id}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          version: grievance.version,
          message: replyText.trim()
        })
      });

      if (replyFile) {
        const formData = new FormData();
        formData.append('file', replyFile);
        try {
          await apiFetch(`/grievances/${id}/attachments`, {
            method: 'POST',
            body: formData
          });
        } catch (uErr) {
          setUploadError(uErr instanceof ApiError ? uErr.reason : 'File upload failed.');
        }
      }

      setReplyText('');
      setReplyFile(null);
      await loadDetail();
    } catch (err) {
      handleActionError(err);
    } finally {
      setActing(false);
    }
  };

  const handleAccept = async () => {
    if (!grievance) return;
    setActing(true);
    setError('');
    setConflictReason('');
    try {
      await apiFetch(`/grievances/${id}/accept`, {
        method: 'POST',
        body: JSON.stringify({ version: grievance.version })
      });
      setAcceptOpen(false);
      await loadDetail();
    } catch (err) {
      setAcceptOpen(false);
      handleActionError(err);
    } finally {
      setActing(false);
    }
  };

  const handleDispute = async (e) => {
    e.preventDefault();
    if (!grievance || !disputeReason.trim()) return;
    setActing(true);
    setError('');
    setConflictReason('');
    try {
      await apiFetch(`/grievances/${id}/dispute`, {
        method: 'POST',
        body: JSON.stringify({
          version: grievance.version,
          reason: disputeReason.trim()
        })
      });
      setDisputeOpen(false);
      setDisputeReason('');
      await loadDetail();
    } catch (err) {
      setDisputeOpen(false);
      handleActionError(err);
    } finally {
      setActing(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <LoadingState message="Loading grievance…" />
      </AppShell>
    );
  }

  if (notFound) {
    return (
      <AppShell>
        <NotFoundState backTo="/grievances" backLabel="Back to my grievances" />
      </AppShell>
    );
  }

  if (!grievance) {
    return (
      <AppShell>
        <ErrorState reason={error} onRetry={loadDetail} />
      </AppShell>
    );
  }

  const canReply = grievance.status === 'Awaiting contractor';
  const canConfirmOrDispute =
    grievance.status === 'Resolved' && Boolean(grievance.disputeWindowOpen);

  let primaryAction = null;
  if (canReply) {
    primaryAction = {
      label: 'Send reply',
      onClick: () => document.getElementById('contractor-reply-box')?.focus(),
      disabled: acting
    };
  } else if (canConfirmOrDispute) {
    primaryAction = {
      label: 'Accept and close',
      onClick: () => setAcceptOpen(true),
      disabled: acting
    };
  }

  const stickyBottomBar = primaryAction ? (
    <div className="flex items-center justify-between gap-3">
      <span className="truncate text-body-sm font-semibold text-ink">{grievance.nextText}</span>
      <button
        type="button"
        onClick={primaryAction.onClick}
        disabled={primaryAction.disabled}
        className="min-h-[44px] shrink-0 rounded-md bg-primary px-4 py-2 text-label-lg text-on-primary"
      >
        {primaryAction.label}
      </button>
    </div>
  ) : null;

  const activeStageIdx = STEPPER_STAGES.indexOf(
    grievance.status === 'Awaiting contractor' || grievance.status === 'Reopened'
      ? 'Under review'
      : grievance.status
  );

  return (
    <AppShell stickyBottomBar={stickyBottomBar}>
      <Link
        to="/grievances"
        className="inline-flex min-h-[44px] items-center gap-2 text-label-lg text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to my grievances
      </Link>

      <div className="mt-3 space-y-5">
        {conflictReason && <ConflictState reason={conflictReason} onReload={loadDetail} />}
        {error && <ErrorState reason={error} onRetry={loadDetail} />}

        <AtAGlance
          grievance={grievance}
          clockNowIso={meta?.clockNowIso}
          primaryAction={primaryAction}
        />

        <nav aria-label="Grievance progress" className="rounded-lg border border-line bg-sheet p-4">
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {STEPPER_STAGES.map((stage, idx) => {
              const reached = idx <= activeStageIdx;
              const isCurrent = idx === activeStageIdx;
              return (
                <li
                  key={stage}
                  className={`rounded-md border px-3 py-2 text-label-md ${
                    isCurrent
                      ? 'border-primary bg-primary-light text-primary'
                      : reached
                        ? 'border-primary/30 bg-surface-container-low text-ink'
                        : 'border-line bg-surface-container-low text-ink-muted'
                  }`}
                >
                  {stage}
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <section className="rounded-lg border border-line bg-sheet p-5">
              <h2 className="font-serif text-headline-sm text-ink">Details</h2>
              <p className="mt-2 whitespace-pre-wrap text-body-md text-ink">
                {grievance.description}
              </p>

              <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-line pt-4 text-body-sm sm:grid-cols-3">
                <div>
                  <dt className="text-label-md text-ink-muted">Submitted</dt>
                  <dd className="mt-0.5 text-ink">
                    {formatIstDateTime(grievance.submittedAt, meta?.clockNowIso)}
                  </dd>
                </div>
                <div>
                  <dt className="text-label-md text-ink-muted">Reference</dt>
                  <dd className="mt-0.5 text-ink">{grievance.reference || '—'}</dd>
                </div>
                <div>
                  <dt className="text-label-md text-ink-muted">Claim amount</dt>
                  <dd className="mt-0.5 text-ink">{formatInr(grievance.amount) || '—'}</dd>
                </div>
              </dl>

              {grievance.linkedGrievance && (
                <div className="mt-4 flex items-center gap-2 rounded-md border border-line bg-surface-container-low px-3 py-2 text-body-sm">
                  <Link2 className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Linked to </span>
                  <Link
                    to={`/grievances/${grievance.linkedGrievance.id}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {grievance.linkedGrievance.number} — {grievance.linkedGrievance.subject}
                  </Link>
                </div>
              )}
            </section>

            {grievance.resolutionText && (
              <section className="rounded-lg border border-primary/40 bg-primary-light/50 p-5">
                <h2 className="font-serif text-headline-sm text-ink">Resolution reply</h2>
                <p className="mt-2 whitespace-pre-wrap text-body-md text-ink">
                  {grievance.resolutionText}
                </p>
                {grievance.resolvedAt && (
                  <p className="mt-2 text-body-sm text-ink-muted">
                    Resolved on {formatIstDateTime(grievance.resolvedAt, meta?.clockNowIso)}
                  </p>
                )}

                {canConfirmOrDispute && (
                  <div className="mt-4 flex flex-wrap gap-3 border-t border-primary/20 pt-4">
                    <button
                      type="button"
                      onClick={() => setAcceptOpen(true)}
                      disabled={acting}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-label-lg text-on-primary transition hover:bg-primary-container"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Accept and close</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDisputeOpen(true)}
                      disabled={acting}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-error/40 bg-sheet px-5 py-2.5 text-label-lg text-error transition hover:bg-error-light"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Submit dispute</span>
                    </button>
                  </div>
                )}
              </section>
            )}

            {canReply && (
              <section className="rounded-lg border border-tertiary/50 bg-tertiary-light/50 p-5">
                <h2 className="font-serif text-headline-sm text-ink">Your reply</h2>
                <p className="mt-1 text-body-sm text-ink-muted">
                  The officer requested more details. Sending your reply resumes the deadline clock.
                </p>
                {uploadError && (
                  <div className="mt-3">
                    <UploadFailedState reason={uploadError} maxUploadMb={maxUploadMb} />
                  </div>
                )}
                <form onSubmit={handleReply} className="mt-3 space-y-3">
                  <textarea
                    id="contractor-reply-box"
                    rows={4}
                    required
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write your reply…"
                    className="w-full rounded-md border border-outline-variant bg-sheet px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none"
                  />
                  <div>
                    <label htmlFor="reply-file" className="block text-body-sm text-ink-muted">
                      Optional file (PDF, JPG, or PNG up to {maxUploadMb} MB)
                    </label>
                    <input
                      id="reply-file"
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                      onChange={(e) => setReplyFile(e.target.files?.[0] || null)}
                      className="mt-1 block w-full text-body-sm text-ink file:mr-3 file:min-h-[44px] file:rounded-md file:border file:border-line file:bg-sheet file:px-4 file:py-2 file:text-label-md"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={acting || !replyText.trim()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-label-lg text-on-primary transition hover:bg-primary-container disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>{acting ? 'Sending…' : 'Send reply'}</span>
                  </button>
                </form>
              </section>
            )}

            <section>
              <h2 className="mb-3 font-serif text-headline-sm text-ink">Messages</h2>
              <Timeline
                messages={messages}
                attachments={attachments}
                clockNowIso={meta?.clockNowIso}
              />
            </section>
          </div>

          <div className="space-y-4">
            <DeadlineCard grievance={grievance} clockNowIso={meta?.clockNowIso} />
            <WhyDeadline
              deadlineExplain={grievance.deadlineExplain}
              clockNowIso={meta?.clockNowIso}
            />
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={acceptOpen}
        title="Accept and close grievance?"
        onClose={() => setAcceptOpen(false)}
      >
        <p className="text-body-md text-ink-muted">
          Confirming this resolution marks <strong>{grievance.number}</strong> as Closed.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => setAcceptOpen(false)}
            className="min-h-[44px] rounded-md border border-line bg-surface-container-low px-4 py-2 text-label-lg text-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleAccept}
            disabled={acting}
            className="min-h-[44px] rounded-md bg-primary px-5 py-2 text-label-lg text-on-primary"
          >
            {acting ? 'Closing…' : 'Accept and close'}
          </button>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={disputeOpen}
        title="Submit dispute"
        onClose={() => setDisputeOpen(false)}
      >
        <p className="text-body-md text-ink-muted">
          Disputing reopens this grievance with the same officer and the system assigns a new
          deadline.
        </p>
        <form onSubmit={handleDispute} className="mt-4 space-y-4">
          <div>
            <label htmlFor="dispute-reason" className="block text-label-lg text-ink">
              Reason for dispute
            </label>
            <textarea
              id="dispute-reason"
              rows={4}
              required
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder="Explain what remains unresolved"
              className="mt-1.5 w-full rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => setDisputeOpen(false)}
              className="min-h-[44px] rounded-md border border-line bg-surface-container-low px-4 py-2 text-label-lg text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={acting || !disputeReason.trim()}
              className="min-h-[44px] rounded-md bg-error px-5 py-2 text-label-lg text-on-error disabled:opacity-50"
            >
              {acting ? 'Submitting…' : 'Submit dispute'}
            </button>
          </div>
        </form>
      </ConfirmDialog>
    </AppShell>
  );
}
