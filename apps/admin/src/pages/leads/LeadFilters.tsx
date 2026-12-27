import React from 'react';
import { Select, Button } from '../../components/common/index.js';
import type { LeadStatus, InterestCategory } from '../../api/client.js';

export const VALID_STATUSES: readonly LeadStatus[] = ['new', 'contacted', 'qualified', 'closed', 'spam'];
export const VALID_CATEGORIES: readonly InterestCategory[] = ['security', 'ai', 'both', 'unsure'];
export const LIMIT_OPTIONS = [10, 20, 50];

interface LeadFiltersProps {
  localSearch: string;
  onSearchChange: (val: string) => void;
  statusParam: string;
  categoryParam: string;
  fromParam: string;
  toParam: string;
  limit: number;
  hasActiveFilters: boolean;
  onFilterChange: (key: string, value: string) => void;
  onReset: () => void;
}

export function LeadFilters({
  localSearch,
  onSearchChange,
  statusParam,
  categoryParam,
  fromParam,
  toParam,
  limit,
  hasActiveFilters,
  onFilterChange,
  onReset,
}: LeadFiltersProps): React.JSX.Element {
  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="lead-filter-q" className="text-sm font-medium text-ink">
            Search
          </label>
          <input
            id="lead-filter-q"
            type="text"
            placeholder="Search name, email, company..."
            value={localSearch}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
          />
        </div>

        <Select
          id="lead-filter-status"
          label="Filter by status"
          value={statusParam}
          onChange={(e) => onFilterChange('status', e.target.value)}
          options={[
            { value: '', label: 'All statuses' },
            ...VALID_STATUSES.map((s) => ({ value: s, label: s })),
          ]}
        />

        <Select
          id="lead-filter-category"
          label="Filter by category"
          value={categoryParam}
          onChange={(e) => onFilterChange('interestCategory', e.target.value)}
          options={[
            { value: '', label: 'All categories' },
            ...VALID_CATEGORIES.map((c) => ({ value: c, label: c })),
          ]}
        />

        <div className="flex flex-col gap-1.5">
          <label htmlFor="lead-filter-from" className="text-sm font-medium text-ink">
            From date
          </label>
          <input
            id="lead-filter-from"
            type="date"
            value={fromParam}
            onChange={(e) => onFilterChange('from', e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="lead-filter-to" className="text-sm font-medium text-ink">
            To date
          </label>
          <input
            id="lead-filter-to"
            type="date"
            value={toParam}
            onChange={(e) => onFilterChange('to', e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-border">
        <div className="flex items-center gap-2">
          <label htmlFor="lead-filter-limit" className="text-xs font-medium text-slate">
            Rows per page:
          </label>
          <select
            id="lead-filter-limit"
            value={limit}
            onChange={(e) => onFilterChange('limit', e.target.value)}
            className="min-h-[44px] px-2.5 py-1 text-xs bg-white text-ink border border-border rounded-[var(--radius-btn)] focus-visible:outline-2 focus-visible:outline-blue"
          >
            {LIMIT_OPTIONS.map((lim) => (
              <option key={lim} value={lim}>
                {lim}
              </option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <Button variant="secondary" onClick={onReset}>
            Reset Filters
          </Button>
        )}
      </div>
    </div>
  );
}
