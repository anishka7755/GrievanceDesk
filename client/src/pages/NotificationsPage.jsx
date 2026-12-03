import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, CheckCheck, ChevronDown, ChevronUp, Mail } from 'lucide-react';
import { AppShell } from '../components/AppShell.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/States.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch, formatIstDateTime } from '../lib/api.js';

export function NotificationsPage() {
  const { user, meta, handleApiError } = useAuth();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [openPreviews, setOpenPreviews] = useState({});

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (unreadOnly) params.set('unreadOnly', 'true');
      const res = await apiFetch(`/notifications?${params.toString()}`);
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount ?? 0);
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, handleApiError]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markRead = async (ids) => {
    setBusy(true);
    setError('');
    try {
      await apiFetch('/notifications/read', {
        method: 'POST',
        body: JSON.stringify(ids ? { ids } : {})
      });
      await loadNotifications();
    } catch (err) {
      handleApiError(err);
      setError(err.reason || 'Could not update notifications.');
    } finally {
      setBusy(false);
    }
  };

  const togglePreview = (id) => {
    setOpenPreviews((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const detailPrefix = user?.role === 'contractor' ? '/grievances' : '/queue';

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-headline-lg text-ink">Notifications</h1>
          <p className="mt-1 text-body-md text-ink-muted">
            {notifications.length} recorded · {unreadCount} unread
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-line bg-sheet p-1">
            <button
              type="button"
              onClick={() => setUnreadOnly(false)}
              aria-pressed={!unreadOnly}
              className={`min-h-[44px] rounded px-3 py-1.5 text-label-md transition ${
                !unreadOnly ? 'bg-primary-light text-primary' : 'text-ink-muted hover:text-ink'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setUnreadOnly(true)}
              aria-pressed={unreadOnly}
              className={`min-h-[44px] rounded px-3 py-1.5 text-label-md transition ${
                unreadOnly ? 'bg-primary-light text-primary' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Unread
            </button>
          </div>

          <button
            type="button"
            onClick={() => markRead(null)}
            disabled={busy || unreadCount === 0}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line bg-sheet px-4 py-2 text-label-lg text-ink transition hover:bg-surface-container disabled:opacity-40"
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            <span>Mark all read</span>
          </button>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {loading && <LoadingState message="Loading notifications…" />}
        {!loading && error && <ErrorState message={error} onRetry={loadNotifications} />}
        {!loading && !error && notifications.length === 0 && (
          <EmptyState
            title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
            body={
              unreadOnly
                ? 'Switch to All to review earlier notifications.'
                : 'Status updates and deadline notices for your account appear here.'
            }
            actionLabel={unreadOnly ? 'Show all' : undefined}
            onAction={unreadOnly ? () => setUnreadOnly(false) : undefined}
          />
        )}

        {!loading &&
          !error &&
          notifications.map((n) => {
            const isUnread = !n.readAt;
            const previewOpen = Boolean(openPreviews[n.id]);
            return (
              <article
                key={n.id}
                className={`rounded-lg border p-4 transition ${
                  isUnread
                    ? 'border-primary/40 bg-sheet'
                    : 'border-line bg-surface-container-low/60'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-label-md ${
                          isUnread
                            ? 'bg-primary-light text-primary'
                            : 'bg-surface-container text-ink-muted'
                        }`}
                      >
                        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isUnread ? 'Unread' : 'Read'}</span>
                      </span>
                      {n.grievanceId && (
                        <Link
                          to={`${detailPrefix}/${n.grievanceId}`}
                          className="font-mono text-label-md text-primary hover:underline"
                        >
                          {n.grievanceNumber || `Grievance #${n.grievanceId}`}
                        </Link>
                      )}
                      <span className="text-body-sm text-ink-muted">
                        {formatIstDateTime(n.createdAt, meta?.clockNowIso)}
                      </span>
                    </div>

                    <h2 className="font-serif text-headline-sm text-ink">{n.title}</h2>
                    <p className="text-body-md text-ink-muted">{n.body}</p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => togglePreview(n.id)}
                      aria-expanded={previewOpen}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-line bg-sheet px-3 py-2 text-label-md text-ink transition hover:bg-surface-container"
                    >
                      <Mail className="h-4 w-4" aria-hidden="true" />
                      <span>Email preview (not sent)</span>
                      {previewOpen ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>

                    {isUnread && (
                      <button
                        type="button"
                        onClick={() => markRead([n.id])}
                        disabled={busy}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-label-md text-on-primary transition hover:bg-primary-container disabled:opacity-50"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Mark read</span>
                      </button>
                    )}
                  </div>
                </div>

                {previewOpen && (
                  <div className="mt-3 rounded-md border border-line bg-paper p-3 text-body-sm">
                    <p className="font-semibold text-ink">Email preview (not sent)</p>
                    <p className="mt-1 text-ink-muted">To: {user?.email}</p>
                    <p className="text-ink-muted">
                      Subject: [{meta?.projectName || 'Grievance Desk'}] {n.title}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-ink">{n.body}</p>
                  </div>
                )}
              </article>
            );
          })}
      </div>
    </AppShell>
  );
}
