import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  HelpCircle,
  History,
  Link2,
  Paperclip,
  Send
} from 'lucide-react';
import { AppShell } from '../components/AppShell.jsx';
import { AtAGlance } from '../components/AtAGlance.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { DeadlineCard } from '../components/DeadlineCard.jsx';
import { InternalPanel } from '../components/InternalPanel.jsx';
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
import { ApiError, apiFetch, formatIstDateTime } from '../lib/api.js';

export function OfficerDetailPage() {
  const { id } = useParams();
  const { meta, handleApiError } = useAuth();
  const maxUploadMb = meta?.uploadLimits?.maxUploadMb ?? 5;

  const [grievance, setGrievance] = useState(null);
  const [messages, setMessages] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [internalNotes, setInternalNotes] = useState([]);
  const [internalAttachments, setInternalAttachments] = useState([]);
  const [history, setHistory] = useState([]);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [conflictReason, setConflictReason] = useState('');
  const [acting, setActing] = useState(false);

  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolutionText, setResolutionText] = useState('');

  const [askOpen, setAskOpen] = useState(false);
  const [askMessage, setAskMessage] = useState('');

  const [noteText, setNoteText] = useState('');
  const [internalFile, setInternalFile] = useState(null);
  const [internalUploadError, setInternalUploadError] = useState('');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setError('');
    setConflictReason('');
    try {
      const [detailRes, msgRes, attRes, notesRes, intAttRes, histRes] = await Promise.all([
        apiFetch(`/grievances/${id}`),
        apiFetch(`/grievances/${id}/messages`),
        apiFetch(`/grievances/${id}/attachments`),
        apiFetch(`/grievances/${id}/internal-notes`),
        apiFetch(`/grievances/${id}/internal-attachments`),
        apiFetch(`/grievances/${id}/history`)
      ]);
      setGrievance(detailRes.grievance);
      setMessages(msgRes.messages || []);
      setAttachments(attRes.attachments || []);
      setInternalNotes(notesRes.notes || []);
      setInternalAttachments(intAttRes.attachments || []);
      setHistory(histRes.history || []);
    } catch (err) {
      handleApiError(err);
      if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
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

  const runTransition = async (slug, body = {}) => {
    if (!grievance) return;
    setActing(true);
    setError('');
    setConflictReason('');
    try {
      await apiFetch(`/grievances/${id}/${slug}`, {
        method: 'POST',
        body: JSON.stringify({ version: grievance.version, ...body })
      });
      setResolveOpen(false);
      setResolutionText('');
      setAskOpen(false);
      setAskMessage('');
      await loadDetail();
    } catch (err) {
      handleActionError(err);
    } finally {
      setActing(false);
    }
  };

  const handleAddInternalNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setActing(true);
    setError('');
    try {
      await apiFetch(`/grievances/${id}/internal-notes`, {
        method: 'POST',
        body: JSON.stringify({ body: noteText.trim() })
      });
      setNoteText('');
      await loadDetail();
    } catch (err) {
      handleActionError(err);
    } finally {
      setActing(false);
    }
  };

  const handleUploadInternalFile = async (e) => {
    e.preventDefault();
    if (!internalFile) return;
    setActing(true);
    setInternalUploadError('');
    try {
      const formData = new FormData();
      formData.append('file', internalFile);
      await apiFetch(`/grievances/${id}/internal-attachments`, {
        method: 'POST',
        body: formData
      });
      setInternalFile(null);
      await loadDetail();
    } catch (err) {
      handleApiError(err);
      setInternalUploadError(err instanceof ApiError ? err.reason : 'Upload failed.');
    } finally {
      setActing(false);
    }
  };

  let primaryAction = null;
  if (grievance?.canAct) {
    if (grievance.status === 'Submitted') {
      primaryAction = {
        label: 'Acknowledge',
        disabled: acting,
        onClick: () => runTransition('acknowledge')
      };
    } else if (grievance.status === 'Acknowledged' || grievance.status === 'Reopened') {
      primaryAction = {
        label: 'Start review',
        disabled: acting,
        onClick: () => runTransition('start-review')
      };
    } else if (grievance.status === 'Under review') {
      primaryAction = {
        label: 'Resolve with written reply',
        disabled: acting,
        onClick: () => setResolveOpen(true)
      };
    }
  }

  const stickyBar = primaryAction ? (
    <button
      type="button"
      onClick={primaryAction.onClick}
      disabled={primaryAction.disabled}
      className="flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-4 py-2.5 text-label-lg text-on-primary disabled:opacity-50"
    >
      {primaryAction.label}
    </button>
  ) : null;

  return (
    <AppShell stickyBottomBar={stickyBar}>
      <div className="mb-4">
        <Link
          to="/queue"
          className="inline-flex min-h-11 items-center gap-1.5 text-label-lg text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to queue</span>
        </Link>
      </div>

      {loading && <LoadingState message="Loading grievance…" />}
      {!loading && notFound && (
        <NotFoundState backTo="/queue" backLabel="Return to queue" />
      )}
      {!loading && !notFound && error && !grievance && (
        <ErrorState message={error} onRetry={loadDetail} />
      )}

      {!loading && grievance && (
        <div className="space-y-6">
          {conflictReason && <ConflictState reason={conflictReason} onReload={loadDetail} />}
          {error && <ErrorState message={error} />}

          <AtAGlance
            grievance={grievance}
            clockNowIso={meta?.clockNowIso}
            primaryAction={primaryAction}
          />

          {!grievance.canAct && grievance.cantActReason && (
            <div
              role="status"
              className="rounded-lg border border-line bg-surface-container-low px-4 py-3 text-body-sm text-ink-muted"
            >
              <strong className="text-ink">Read-only:</strong> {grievance.cantActReason}
            </div>
          )}

          {grievance.canAct && grievance.status === 'Under review' && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setAskOpen(true)}
                disabled={acting}
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line bg-sheet px-4 py-2 text-label-lg text-ink transition hover:bg-surface-container disabled:opacity-50"
              >
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
                <span>Ask contractor</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <section className="rounded-lg border border-line bg-sheet p-5">
                <h2 className="font-headline text-headline-sm text-ink">Details</h2>
                <p className="mt-2 whitespace-pre-wrap text-body-md text-ink">
                  {grievance.description}
                </p>

                <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-line pt-4 text-body-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-label-md text-ink-muted">Contractor</dt>
                    <dd className="mt-0.5 text-ink">{grievance.companyName || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-label-md text-ink-muted">Submitted</dt>
                    <dd className="mt-0.5 text-ink">
                      {formatIstDateTime(grievance.submittedAt, meta?.clockNowIso)}
                    </dd>
                  </div>
                  {grievance.reference && (
                    <div>
                      <dt className="text-label-md text-ink-muted">Reference</dt>
                      <dd className="mt-0.5 text-ink">{grievance.reference}</dd>
                    </div>
                  )}
                  {grievance.linkedGrievance && (
                    <div>
                      <dt className="text-label-md text-ink-muted">Linked earlier grievance</dt>
                      <dd className="mt-0.5">
                        <Link
                          to={`/queue/${grievance.linkedGrievance.id}`}
                          className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                        >
                          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {grievance.linkedGrievance.number} — {grievance.linkedGrievance.subject}
                          </span>
                        </Link>
                      </dd>
                    </div>
                  )}
                </dl>

                {grievance.resolutionText && (
                  <div className="mt-4 rounded-md border border-primary/30 bg-primary-light/50 p-4">
                    <h3 className="text-label-lg text-primary">Written resolution</h3>
                    <p className="mt-1 whitespace-pre-wrap text-body-md text-ink">
                      {grievance.resolutionText}
                    </p>
                  </div>
                )}
              </section>

              <Timeline
                messages={messages}
                attachments={attachments}
                clockNowIso={meta?.clockNowIso}
              />

              <InternalPanel>
                <div className="space-y-4">
                  {internalNotes.length === 0 ? (
                    <p className="text-body-sm text-ink-muted">No internal notes yet.</p>
                  ) : (
                    <ul className="space-y-2.5">
                      {internalNotes.map((n) => (
                        <li key={n.id} className="rounded-md border border-tertiary/30 bg-sheet/80 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
                            <span className="font-semibold text-ink">{n.authorName}</span>
                            <span className="text-ink-muted">
                              {formatIstDateTime(n.createdAt, meta?.clockNowIso)}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-body-sm text-ink">{n.body}</p>
                        </li>
                      ))}
                    </ul>
                  )}

                  <form onSubmit={handleAddInternalNote} className="space-y-2 border-t border-tertiary/30 pt-3">
                    <label htmlFor="internal-note-input" className="block text-label-md text-ink">
                      Add internal note
                    </label>
                    <textarea
                      id="internal-note-input"
                      rows={3}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      placeholder="Write a staff-only note…"
                      className="w-full rounded-md border border-line bg-sheet px-3 py-2 text-body-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                    <button
                      type="submit"
                      disabled={acting || !noteText.trim()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-md bg-ink px-4 py-2 text-label-md text-paper transition hover:opacity-90 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>Save internal note</span>
                    </button>
                  </form>

                  <div className="border-t border-tertiary/30 pt-3">
                    <h3 className="text-label-md text-ink">Internal files</h3>
                    {internalAttachments.length === 0 ? (
                      <p className="mt-1 text-body-sm text-ink-muted">No internal files uploaded.</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {internalAttachments.map((a) => (
                          <li key={a.id} className="text-body-sm">
                            <a
                              href={`/internal-attachments/${a.id}`}
                              className="inline-flex min-h-11 items-center gap-1.5 text-primary hover:underline"
                            >
                              <Paperclip className="h-4 w-4" aria-hidden="true" />
                              <span>{a.originalName}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}

                    {internalUploadError && (
                      <div className="mt-2">
                        <UploadFailedState
                          reason={internalUploadError}
                          maxUploadMb={maxUploadMb}
                        />
                      </div>
                    )}

                    <form onSubmit={handleUploadInternalFile} className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="file"
                        aria-label="Upload internal attachment"
                        onChange={(e) => setInternalFile(e.target.files?.[0] || null)}
                        className="min-h-11 text-body-sm text-ink file:mr-3 file:rounded-md file:border file:border-line file:bg-sheet file:px-3 file:py-2 file:text-label-md"
                      />
                      <button
                        type="submit"
                        disabled={acting || !internalFile}
                        className="min-h-11 rounded-md border border-line bg-sheet px-4 py-2 text-label-md text-ink hover:bg-surface-container disabled:opacity-50"
                      >
                        Upload internal file
                      </button>
                    </form>
                  </div>
                </div>
              </InternalPanel>

              <section className="rounded-lg border border-line bg-sheet p-5">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  <h2 className="font-headline text-headline-sm text-ink">Audit history</h2>
                </div>
                {history.length === 0 ? (
                  <p className="mt-2 text-body-sm text-ink-muted">No audit entries yet.</p>
                ) : (
                  <ul className="mt-3 space-y-2 border-t border-line pt-3">
                    {history.map((h) => (
                      <li key={h.id} className="flex flex-wrap items-baseline justify-between gap-2 text-body-sm">
                        <div>
                          <span className="font-mono text-label-md text-ink">{h.action}</span>
                          <span className="ml-2 text-ink-muted">by {h.actorName}</span>
                        </div>
                        <span className="text-ink-muted">
                          {formatIstDateTime(h.clockAt, meta?.clockNowIso)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <div className="space-y-6">
              <DeadlineCard grievance={grievance} clockNowIso={meta?.clockNowIso} />
              <WhyDeadline
                deadlineExplain={grievance.deadlineExplain}
                clockNowIso={meta?.clockNowIso}
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={resolveOpen}
        title="Resolve with written reply"
        onClose={() => setResolveOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!resolutionText.trim()) return;
            runTransition('resolve', { resolutionText: resolutionText.trim() });
          }}
          className="space-y-4"
        >
          <p className="text-body-sm text-ink-muted">
            Once resolved, the contractor has 10 working days to accept and close or submit a dispute.
          </p>
          <div>
            <label htmlFor="resolution-text" className="block text-label-md text-ink">
              Written resolution
            </label>
            <textarea
              id="resolution-text"
              rows={4}
              required
              value={resolutionText}
              onChange={(e) => setResolutionText(e.target.value)}
              placeholder="Explain the decision and any approved action…"
              className="mt-1 w-full rounded-md border border-line bg-paper px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setResolveOpen(false)}
              className="min-h-11 rounded-md border border-line px-4 py-2 text-label-lg text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={acting || !resolutionText.trim()}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 py-2 text-label-lg text-on-primary disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Confirm resolution</span>
            </button>
          </div>
        </form>
      </ConfirmDialog>

      <ConfirmDialog
        open={askOpen}
        title="Ask contractor"
        onClose={() => setAskOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!askMessage.trim()) return;
            runTransition('ask', { message: askMessage.trim() });
          }}
          className="space-y-4"
        >
          <p className="text-body-sm text-ink-muted">
            Asking the contractor pauses the deadline clock until they reply.
          </p>
          <div>
            <label htmlFor="ask-message" className="block text-label-md text-ink">
              Question for contractor
            </label>
            <textarea
              id="ask-message"
              rows={4}
              required
              value={askMessage}
              onChange={(e) => setAskMessage(e.target.value)}
              placeholder="Specify the documents or clarification needed…"
              className="mt-1 w-full rounded-md border border-line bg-paper px-3 py-2 text-body-md text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setAskOpen(false)}
              className="min-h-11 rounded-md border border-line px-4 py-2 text-label-lg text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={acting || !askMessage.trim()}
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 py-2 text-label-lg text-on-primary disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>Send question</span>
            </button>
          </div>
        </form>
      </ConfirmDialog>
    </AppShell>
  );
}
