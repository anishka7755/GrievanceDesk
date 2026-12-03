import { useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';

const STATUS_OPTIONS = [
  'Submitted',
  'Acknowledged',
  'Under review',
  'Awaiting contractor',
  'Resolved',
  'Closed',
  'Reopened'
];

export function SearchBox({
  q,
  onQChange,
  status,
  onStatusChange,
  level,
  onLevelChange,
  category,
  onCategoryChange,
  packageId,
  onPackageIdChange,
  categories = [],
  packages = [],
  placeholder = 'Search by number, subject, reference, or package…',
  onClear
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilterCount = [status, level, category, packageId].filter(Boolean).length;
  const hasFilters = Boolean(q || activeFilterCount > 0);

  return (
    <div className="rounded-lg border border-line bg-sheet p-3 sm:p-4">
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={q}
              onChange={(e) => onQChange(e.target.value)}
              placeholder={placeholder}
              aria-label="Search grievances"
              className="min-h-11 w-full rounded-md border border-outline-variant bg-surface-container-lowest py-2 pl-10 pr-3 text-body-md text-ink placeholder:text-ink-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border px-3 py-2 text-label-md transition md:hidden ${
              filtersOpen || activeFilterCount > 0
                ? 'border-primary bg-primary-light text-primary'
                : 'border-line bg-surface-container-low text-ink'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>
        </div>

        <div className={`${filtersOpen ? 'flex' : 'hidden'} flex-wrap gap-2 md:flex`}>
          <select
            value={status}
            onChange={(e) => onStatusChange(e.target.value)}
            aria-label="Filter by status"
            className="min-h-11 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {typeof onLevelChange === 'function' && (
            <select
              value={level || ''}
              onChange={(e) => onLevelChange(e.target.value)}
              aria-label="Filter by level"
              className="min-h-11 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="">All levels</option>
              <option value="1">Level 1</option>
              <option value="2">Level 2</option>
              <option value="3">Level 3</option>
            </select>
          )}

          <select
            value={category}
            onChange={(e) => onCategoryChange(e.target.value)}
            aria-label="Filter by category"
            className="min-h-11 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={packageId}
            onChange={(e) => onPackageIdChange(e.target.value)}
            aria-label="Filter by package"
            className="min-h-11 rounded-md border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            <option value="">All packages</option>
            {packages.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex min-h-11 items-center gap-1 rounded-md border border-line bg-surface-container-low px-3 py-2 text-label-md text-ink-muted transition hover:bg-surface-container hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
