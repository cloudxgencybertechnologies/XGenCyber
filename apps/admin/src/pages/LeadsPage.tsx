import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  listLeads,
  ApiError,
  type AdminLeadListItem,
  type LeadStatus,
  type InterestCategory,
  type AdminLeadsQuery,
} from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Alert, Button } from '../components/common/index.js';
import {
  LeadFilters,
  VALID_STATUSES,
  VALID_CATEGORIES,
  LIMIT_OPTIONS,
} from './leads/LeadFilters.js';
import { LeadsTable } from './leads/LeadsTable.js';
import { LeadExportButton } from './leads/LeadExportButton.js';
import { buildLocalEndOfDay } from './leads/leadUtils.js';

export function LeadsPage(): React.JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();

  const statusParam = searchParams.get('status') || '';
  const categoryParam = searchParams.get('interestCategory') || '';
  const qParam = searchParams.get('q') || '';
  const fromParam = searchParams.get('from') || '';
  const toParam = searchParams.get('to') || '';

  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const rawLimit = parseInt(searchParams.get('limit') || '20', 10);
  const limit = LIMIT_OPTIONS.includes(rawLimit) ? rawLimit : 20;

  const activeStatus: LeadStatus | undefined = VALID_STATUSES.includes(statusParam as LeadStatus)
    ? (statusParam as LeadStatus)
    : undefined;

  const activeCategory: InterestCategory | undefined = VALID_CATEGORIES.includes(
    categoryParam as InterestCategory,
  )
    ? (categoryParam as InterestCategory)
    : undefined;

  // Debounced search
  const [localSearch, setLocalSearch] = useState<string>(qParam);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLocalSearch(qParam);
  }, [qParam]);

  const handleSearchChange = (value: string) => {
    setLocalSearch(value);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (value.trim()) {
        next.set('q', value.trim());
      } else {
        next.delete('q');
      }
      next.set('page', '1');
      setSearchParams(next);
    }, 300);
  };

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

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

  const handleResetFilters = () => {
    setSearchParams(new URLSearchParams());
  };

  const handlePageChange = (newPage: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(newPage));
    setSearchParams(next);
  };

  const [announcement, setAnnouncement] = useState('');
  const announce = (msg: string) => setAnnouncement(msg);

  const query: AdminLeadsQuery = useMemo(() => {
    const q: AdminLeadsQuery = { page, limit };
    if (activeStatus) q.status = activeStatus;
    if (activeCategory) q.interestCategory = activeCategory;
    if (qParam.trim()) q.q = qParam.trim();
    if (fromParam) q.from = new Date(fromParam);
    if (toParam) {
      q.to = buildLocalEndOfDay(toParam);
    }
    return q;
  }, [page, limit, activeStatus, activeCategory, qParam, fromParam, toParam]);

  const exportQuery = useMemo(() => {
    const eq: Partial<AdminLeadsQuery> = {};
    if (activeStatus) eq.status = activeStatus;
    if (activeCategory) eq.interestCategory = activeCategory;
    if (qParam.trim()) eq.q = qParam.trim();
    if (fromParam) eq.from = new Date(fromParam);
    if (toParam) {
      eq.to = buildLocalEndOfDay(toParam);
    }
    return eq;
  }, [activeStatus, activeCategory, qParam, fromParam, toParam]);

  const { data, loading, error, retry } = useApiQuery(
    (signal) => listLeads(query, signal),
    [page, limit, activeStatus, activeCategory, qParam, fromParam, toParam],
  );

  const leads: AdminLeadListItem[] = data?.data ?? [];
  const total = data?.meta.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const canPrev = page > 1 && !loading;
  const canNext = page < totalPages && !loading;

  const hasActiveFilters = Boolean(
    activeStatus || activeCategory || qParam || fromParam || toParam || limit !== 20 || page !== 1,
  );

  let errorMessage: string | null = null;
  if (error) {
    if (error instanceof ApiError && error.status === 429) {
      const sec = error.retryAfterSeconds;
      errorMessage =
        sec !== null && sec !== undefined
          ? `Too many requests. Try again in ${sec} seconds.`
          : 'Rate limit exceeded. Please try again later.';
    } else {
      errorMessage = error.message || 'Failed to load leads.';
    }
  }

  return (
    <div className="space-y-6">
      {/* Live Region Announcement */}
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>

      <div className="border-b border-border pb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Leads Inbox</h1>
          <p className="mt-1 text-sm text-slate">
            Inbound customer leads, service requests, and consultation inquiries.
          </p>
        </div>
        <LeadExportButton query={exportQuery} announce={announce} />
      </div>

      <LeadFilters
        localSearch={localSearch}
        onSearchChange={handleSearchChange}
        statusParam={statusParam}
        categoryParam={categoryParam}
        fromParam={fromParam}
        toParam={toParam}
        limit={limit}
        hasActiveFilters={hasActiveFilters}
        onFilterChange={updateFilter}
        onReset={handleResetFilters}
      />

      {errorMessage && (
        <div className="space-y-3">
          <Alert variant="danger">{errorMessage}</Alert>
          <Button variant="secondary" onClick={retry}>
            Retry
          </Button>
        </div>
      )}

      {loading && !data && (
        <div className="rounded-[var(--radius-card)] border border-border bg-white p-8 text-center text-slate">
          Loading leads...
        </div>
      )}

      {!loading && !errorMessage && leads.length === 0 && (
        <div className="rounded-[var(--radius-card)] border border-border bg-white p-12 text-center">
          <p className="text-ink font-medium text-base">
            {hasActiveFilters ? 'No leads match these filters' : 'No leads yet'}
          </p>
          <p className="mt-1 text-sm text-slate">
            {hasActiveFilters
              ? 'Try adjusting or clearing your search filters to find inbound leads.'
              : 'Inbound customer inquiries will appear here when submitted through the public site.'}
          </p>
          {hasActiveFilters && (
            <div className="mt-4">
              <Button variant="secondary" onClick={handleResetFilters}>
                Clear Filters
              </Button>
            </div>
          )}
        </div>
      )}

      {leads.length > 0 && (
        <LeadsTable
          leads={leads}
          searchParamsString={searchParams.toString()}
          page={page}
          totalPages={totalPages}
          total={total}
          canPrev={canPrev}
          canNext={canNext}
          onPageChange={handlePageChange}
        />
      )}
    </div>
  );
}
