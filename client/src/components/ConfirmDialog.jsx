import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ConfirmDialog({
  open,
  title,
  onClose,
  onCancel,
  onConfirm,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  busy = false,
  children
}) {
  const panelRef = useRef(null);
  const handleClose = onClose || onCancel;
  const closeRef = useRef(handleClose);
  closeRef.current = handleClose;

  useEffect(() => {
    if (!open) return undefined;
    const prevFocused = document.activeElement;
    const panel = panelRef.current;
    const focusables = panel ? Array.from(panel.querySelectorAll(FOCUSABLE_SELECTOR)) : [];
    if (focusables.length > 0) {
      focusables[0].focus();
    }

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeRef.current?.();
        return;
      }
      if (e.key === 'Tab' && panel) {
        const items = Array.from(panel.querySelectorAll(FOCUSABLE_SELECTOR));
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (prevFocused && typeof prevFocused.focus === 'function') {
        prevFocused.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 transition-opacity duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
    >
      <div
        ref={panelRef}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-line bg-sheet p-6 shadow-md transition-opacity duration-200"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="dialog-title" className="font-headline text-headline-md text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close dialog"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-ink-muted transition hover:bg-surface-container hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-4">
          {children || (
            <div className="space-y-4">
              {description && <p className="text-body-sm text-ink-muted">{description}</p>}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={busy}
                  className="min-h-11 rounded-md border border-line px-4 py-2 text-label-lg text-ink disabled:opacity-50"
                >
                  {cancelLabel}
                </button>
                <button
                  type="button"
                  onClick={onConfirm}
                  disabled={busy}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-md px-4 py-2 text-label-lg disabled:opacity-50 ${
                    danger ? 'bg-error text-on-error' : 'bg-primary text-on-primary'
                  }`}
                >
                  {busy ? 'Working…' : confirmLabel}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
