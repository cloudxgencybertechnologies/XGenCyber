import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listAuditLogs, type ListAuditLogsQuery } from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Alert, Button, TextField } from '../components/common/index.js';
import { AuditLogsTable } from './audit/AuditLogsTable.js';

const ENTITY_TYPE_OPTIONS = [
  { label: 'All Entities', value: '' },
  { label: 'Service', value: 'Service' },
  { label: 'ServiceGroup', value: 'ServiceGroup' },
  { label: 'Lead', value: 'Lead' },
  { label: 'Setting', value: 'Setting' },
  { label: 'TeamMember', value: 'TeamMember' },
  { label: 'Faq', value: 'Faq' },
  { label: 'User', value: 'User' },
  { label: 'Session', value: 'Session' },
];

const LIMIT_OPTIONS = [10, 20, 50];

export function AuditLogsPage(): React.JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const rawLimit = parseInt(searchParams.get('limit') || '20', 10);
  const limit = LIMIT_OPTIONS.includes(rawLimit) ? rawLimit : 20;

  const entityType = searchParams.get('entityType') || '';
  const actor = searchParams.get('actor') || '';
  const from = searchParams.get('from') || '';
  const to = searchParams.get('to') || '';

  const query: ListAuditLogsQuery = useMemo(() => {
    const q: ListAuditLogsQuery = { page, limit };
    if (entityType) q.entityType = entityType;
    if (actor) q.actor = actor;
    if (from) q.from = from;
    if (to) q.to = to;
    return q;
  }, [page, limit, entityType, actor, from, to]);

  const { data, loading, error, errorMessage, retry } = useApiQuery(
    (signal) => listAuditLogs(query, signal),
    [page, limit, entityType, actor, from, to],
  );

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value && value.trim()) {
      next.set(key, value.trim());
    } else {
      next.delete(key);
    }
    next.set('page', '1');
    setSearchParams(next);
  };

  const handlePageChange = (newPage: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(newPage));
    setSearchParams(next);
  };

  const handleResetFilters = () => {
    setSearchParams(new URLSearchParams());
  };

  const total = data?.meta.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const canPrev = page > 1 && !loading;
  const canNext = page < totalPages && !loading;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="border-b border-border pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-ink">Audit Log</h1>
        <p className="mt-1 text-sm text-slate">
          Immutable audit records of administrative events and system actions.
        </p>
      </div>

      {/* Filters Form */}
      <div className="rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Entity Type Filter */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="filter-entity-type" className="text-sm font-medium text-ink">
              Entity Type
            </label>
            <select
              id="filter-entity-type"
              value={entityType}
              onChange={(e) => updateFilter('entityType', e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
            >
              {ENTITY_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Actor Filter */}
          <TextField
            id="filter-actor"
            label="Actor ID"
            placeholder="e.g. 64f1a2b3..."
            value={actor}
            onChange={(e) => updateFilter('actor', e.target.value)}
          />

          {/* Date From */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="filter-from" className="text-sm font-medium text-ink">
              From Date
            </label>
            <input
              id="filter-from"
              type="date"
              value={from}
              onChange={(e) => updateFilter('from', e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
            />
          </div>

          {/* Date To */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="filter-to" className="text-sm font-medium text-ink">
              To Date
            </label>
            <input
              id="filter-to"
              type="date"
              value={to}
              onChange={(e) => updateFilter('to', e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white text-ink border border-border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-border">
          {/* Rows Per Page */}
          <div className="flex items-center gap-2">
            <label htmlFor="filter-limit" className="text-xs font-medium text-slate">
              Rows per page:
            </label>
            <select
              id="filter-limit"
              value={limit}
              onChange={(e) => updateFilter('limit', e.target.value)}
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
          {(entityType || actor || from || to || limit !== 20 || page !== 1) && (
            <Button variant="secondary" onClick={handleResetFilters}>
              Reset Filters
            </Button>
          )}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="space-y-4">
          <Alert variant="danger">{errorMessage}</Alert>
          <div>
            <Button variant="secondary" onClick={retry}>
              Retry
            </Button>
          </div>
        </div>
      )}

      {/* Table Container */}
      <AuditLogsTable loading={loading} error={Boolean(error)} logs={data?.data ?? []} />

      {/* Pagination Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <span className="text-xs sm:text-sm text-slate">
          Page {page} of {totalPages} ({total} total)
        </span>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            disabled={!canPrev}
            onClick={() => handlePageChange(page - 1)}
            aria-label="Previous page"
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={!canNext}
            onClick={() => handlePageChange(page + 1)}
            aria-label="Next page"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
