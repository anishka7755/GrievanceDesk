import { Paperclip, MessageSquare } from 'lucide-react';
import { formatIstDateTime } from '../lib/api.js';

export function Timeline({ messages = [], attachments = [], clockNowIso }) {
  const items = [
    ...messages.map((m) => ({
      kind: 'message',
      id: `msg-${m.id}`,
      createdAt: m.createdAt,
      senderName: m.senderName,
      senderRole: m.senderRole,
      body: m.body
    })),
    ...attachments.map((a) => ({
      kind: 'attachment',
      id: `att-${a.id}`,
      rawId: a.id,
      createdAt: a.createdAt,
      senderName: a.uploaderName || 'Attachment',
      filename: a.filename,
      sizeBytes: a.sizeBytes
    }))
  ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  if (items.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-sheet p-5 text-body-md text-ink-muted">
        No messages or files yet.
      </div>
    );
  }

  return (
    <ol className="space-y-3" aria-label="Messages and files">
      {items.map((item) => (
        <li
          key={item.id}
          className="rounded-lg border border-line bg-sheet p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
            <div className="flex items-center gap-2 font-semibold text-ink">
              {item.kind === 'message' ? (
                <MessageSquare className="h-4 w-4 text-primary" aria-hidden="true" />
              ) : (
                <Paperclip className="h-4 w-4 text-primary" aria-hidden="true" />
              )}
              <span>{item.senderName}</span>
              {item.senderRole && (
                <span className="rounded bg-surface-container px-2 py-0.5 text-label-sm capitalize text-ink-muted">
                  {item.senderRole}
                </span>
              )}
            </div>
            <time className="text-ink-muted" dateTime={item.createdAt}>
              {formatIstDateTime(item.createdAt, clockNowIso)}
            </time>
          </div>

          {item.kind === 'message' ? (
            <p className="mt-2 whitespace-pre-wrap text-body-md text-ink">{item.body}</p>
          ) : (
            <div className="mt-2">
              <a
                href={`/attachments/${item.rawId}`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line bg-surface-container-low px-3 py-2 text-label-lg text-primary underline-offset-2 hover:bg-surface-container hover:underline"
              >
                <Paperclip className="h-4 w-4" aria-hidden="true" />
                <span>{item.filename}</span>
                {item.sizeBytes != null && (
                  <span className="text-label-md text-ink-muted">
                    ({Math.max(1, Math.round(item.sizeBytes / 1024))} KB)
                  </span>
                )}
              </a>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
