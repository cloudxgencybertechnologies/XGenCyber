import React from 'react';
import type { ServiceGroup } from '../../api/client.js';
import { Button } from '../../components/common/index.js';
import { Categories, ServiceStatuses } from '@site/shared';

export const LIMIT_OPTIONS = [10, 20, 50, 100, 200];

export interface ServicesFiltersProps {
  localSearch: string;
  onSearchChange: (value: string) => void;
  categoryParam: string;
  statusParam: string;
  groupParam: string;
  onUpdateFilter: (key: string, value: string) => void;
  groups: ServiceGroup[];
  limit: number;
  page: number;
  qParam: string;
  onResetFilters: () => void;
}

export function ServicesFilters({
  localSearch,
  onSearchChange,
  categoryParam,
  statusParam,
  groupParam,
  onUpdateFilter,
  groups,
  limit,
  page,
  qParam,
  onResetFilters,
}: ServicesFiltersProps): React.JSX.Element {
  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Search Box */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-q" className="text-sm font-medium text-ink">
            Search
          </label>
          <input
            id="filter-q"
            type="text"
            placeholder="Search title or summary..."
            value={localSearch}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
          />
        </div>

        {/* Category Filter */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-category" className="text-sm font-medium text-ink">
            Category
          </label>
          <select
            id="filter-category"
            value={categoryParam}
            onChange={(e) => onUpdateFilter('category', e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
          >
            <option value="">All Categories</option>
            {Categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'security' ? 'Security' : 'AI Solutions'}
              </option>
            ))}
          </select>
        </div>

        {/* Group Filter */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-group" className="text-sm font-medium text-ink">
            Group
          </label>
          <select
            id="filter-group"
            value={groupParam}
            onChange={(e) => onUpdateFilter('group', e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
          >
            <option value="">All Groups</option>
            {groups.map((grp) => (
              <option key={grp.id} value={grp.id}>
                {grp.name} ({grp.category === 'security' ? 'Security' : 'AI'})
              </option>
            ))}
          </select>
        </div>

        {/* Status Filter */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-status" className="text-sm font-medium text-ink">
            Status
          </label>
          <select
            id="filter-status"
            value={statusParam}
            onChange={(e) => onUpdateFilter('status', e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
          >
            <option value="">All Statuses</option>
            {ServiceStatuses.map((st) => (
              <option key={st} value={st}>
                {st === 'published' ? 'Published' : 'Draft'}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-border">
        {/* Rows per page */}
        <div className="flex items-center gap-2">
          <label htmlFor="filter-limit" className="text-xs font-medium text-slate">
            Rows per page:
          </label>
          <select
            id="filter-limit"
            value={limit}
            onChange={(e) => onUpdateFilter('limit', e.target.value)}
            className="min-h-[44px] px-2.5 py-1 text-xs bg-white text-ink border border-border rounded-[var(--radius-btn)] focus-visible:outline-2 focus-visible:outline-blue"
          >
            {LIMIT_OPTIONS.map((lim) => (
              <option key={lim} value={lim}>
                {lim}
              </option>
            ))}
          </select>
        </div>

        {/* Reset Filters */}
        {(categoryParam || statusParam || groupParam || qParam || limit !== 20 || page !== 1) && (
          <Button variant="secondary" onClick={onResetFilters}>
            Reset Filters
          </Button>
        )}
      </div>
    </div>
  );
}
