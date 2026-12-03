import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  Layers,
  MessageSquareWarning,
  RotateCcw,
  Send
} from 'lucide-react';

const STATUS_STYLES = {
  Submitted: {
    icon: Send,
    classes: 'border-line bg-surface-container text-ink'
  },
  Acknowledged: {
    icon: FileCheck2,
    classes: 'border-secondary/30 bg-secondary-container/60 text-on-secondary-fixed'
  },
  'Under review': {
    icon: Eye,
    classes: 'border-primary/30 bg-primary-light text-primary'
  },
  'Awaiting contractor': {
    icon: MessageSquareWarning,
    classes: 'border-tertiary/40 bg-tertiary-light text-on-tertiary-container'
  },
  Resolved: {
    icon: CheckCircle2,
    classes: 'border-primary/40 bg-primary-fixed/50 text-on-primary-fixed'
  },
  Closed: {
    icon: Clock,
    classes: 'border-outline-variant bg-surface-container-high text-ink-muted'
  },
  Reopened: {
    icon: RotateCcw,
    classes: 'border-tertiary/50 bg-tertiary-fixed/60 text-on-tertiary-fixed'
  }
};

export function StatusChip({ status }) {
  const cfg = STATUS_STYLES[status] || STATUS_STYLES.Submitted;
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-label-md ${cfg.classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}

export function LevelMarker({ level }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-container-low px-2.5 py-1 text-label-md text-ink-muted">
      <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Level {level}</span>
    </span>
  );
}

export function BreachedMarker({ breachedAt }) {
  if (!breachedAt) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-error/40 bg-error-light px-2.5 py-1 text-label-md text-error">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>Breached</span>
    </span>
  );
}
