import { Lock } from 'lucide-react';

export function InternalPanel({ children }) {
  return (
    <section
      aria-label="Internal staff notes"
      className="rounded-lg border border-dashed border-tertiary/50 bg-tertiary-light/70 p-5"
    >
      <div className="flex items-center gap-2 text-label-lg text-on-tertiary-container">
        <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Internal: contractor cannot see this</span>
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}
