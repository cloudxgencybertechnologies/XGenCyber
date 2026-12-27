import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  listServices,
  listGroups,
  type ServiceGroup,
} from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { ServicesFilters, LIMIT_OPTIONS } from './services/ServicesFilters.js';
import { ServicesTable } from './services/ServicesTable.js';
import { ServicesPagination } from './services/ServicesPagination.js';
import { ServicesActionDialog } from './services/ServicesActionDialog.js';
import { ServicesAlerts } from './services/ServicesAlerts.js';
import { useServicesActions } from './services/useServicesActions.js';

export function ServicesPage(): React.JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();

  // URL search params
  const categoryParam = searchParams.get('category') || '';
  const statusParam = searchParams.get('status') || '';
  const groupParam = searchParams.get('group') || '';
  const qParam = searchParams.get('q') || '';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const rawLimit = parseInt(searchParams.get('limit') || '20', 10);
  const limit = LIMIT_OPTIONS.includes(rawLimit) ? rawLimit : 20;

  // Local search query for 300ms debouncing
  const [localSearch, setLocalSearch] = useState<string>(qParam);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setLocalSearch(qParam);
  }, [qParam]);

  const handleSearchChange = (value: string) => {
    setLocalSearch(value);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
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
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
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

  // Fetch groups for name resolution and group filtering
  const { data: groupsData } = useApiQuery(
    (signal) => listGroups(signal),
    [],
  );

  const groupMap = useMemo(() => {
    const map = new Map<string, ServiceGroup>();
    if (groupsData?.data) {
      for (const g of groupsData.data) {
        map.set(g.id, g);
      }
    }
    return map;
  }, [groupsData]);

  // Fetch services query: when a group is selected, fetch with limit 100 on page 1 for client-side group filtering
  const effectiveLimit = groupParam ? 100 : limit;
  const effectivePage = groupParam ? 1 : page;

  const query = useMemo(() => {
    const q: {
      status?: 'draft' | 'published';
      category?: 'security' | 'ai';
      q?: string;
      page?: number;
      limit?: number;
    } = { page: effectivePage, limit: effectiveLimit };

    if (categoryParam === 'security' || categoryParam === 'ai') {
      q.category = categoryParam;
    }
    if (statusParam === 'draft' || statusParam === 'published') {
      q.status = statusParam;
    }
    if (qParam.trim()) {
      q.q = qParam.trim();
    }
    return q;
  }, [categoryParam, statusParam, qParam, effectivePage, effectiveLimit]);

  const {
    data: servicesData,
    loading,
    error,
    errorMessage,
    retry,
  } = useApiQuery(
    (signal) => listServices(query, signal),
    [categoryParam, statusParam, qParam, groupParam, effectivePage, effectiveLimit],
  );

  // Filter by group on the client if groupParam is set (the API query schema supports status, category, q)
  const services = useMemo(() => {
    const list = servicesData?.data || [];
    if (!groupParam) return list;
    return list.filter((s) => s.group === groupParam);
  }, [servicesData, groupParam]);

  const totalServicesInDb = servicesData?.meta.total ?? 0;
  const isGroupExceeding100 = Boolean(groupParam && totalServicesInDb > 100);

  const total = groupParam ? services.length : totalServicesInDb;
  const totalPages = groupParam ? 1 : Math.max(1, Math.ceil(total / limit));
  const currentPage = groupParam ? 1 : page;
  const canPrev = !groupParam && currentPage > 1 && !loading;
  const canNext = !groupParam && currentPage < totalPages && !loading;

  // Check if reordering is enabled: only when filtered to a single group
  const isReorderEnabled = Boolean(groupParam && groupParam.trim().length > 0);

  const {
    actionTarget,
    setActionTarget,
    actionLoading,
    actionError,
    missingFields,
    conflictOccurred,
    liveStatusMessage,
    reorderLoading,
    handleActionConfirm,
    handleMove,
    handleReloadConflict,
    handleCloseActionDialog,
  } = useServicesActions({
    services,
    isReorderEnabled,
    onRefresh: retry,
  });

  return (
    <div className="space-y-6">
      {/* Live Region for Screen Readers */}
      <div aria-live="polite" className="sr-only">
        {liveStatusMessage}
      </div>

      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Services</h1>
          <p className="mt-1 text-sm text-slate">
            Manage cybersecurity services and AI solutions offerings.
          </p>
        </div>
        <div>
          <Link
            to="/services/new"
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-blue rounded-[var(--radius-btn)] transition-colors hover:bg-blue-hover focus-visible:outline-2 focus-visible:outline-blue"
          >
            New service
          </Link>
        </div>
      </div>

      {/* Alerts and Query Errors */}
      <ServicesAlerts
        conflictOccurred={conflictOccurred}
        actionError={actionError}
        missingFields={missingFields}
        isGroupExceeding100={isGroupExceeding100}
        queryError={Boolean(error)}
        queryErrorMessage={errorMessage}
        onReloadConflict={handleReloadConflict}
        onRetryQuery={retry}
      />

      {/* Filters Form */}
      <ServicesFilters
        localSearch={localSearch}
        onSearchChange={handleSearchChange}
        categoryParam={categoryParam}
        statusParam={statusParam}
        groupParam={groupParam}
        onUpdateFilter={updateFilter}
        groups={groupsData?.data || []}
        limit={limit}
        page={page}
        qParam={qParam}
        onResetFilters={handleResetFilters}
      />

      {/* Reorder Helper Message */}
      {!isReorderEnabled && (
        <p className="text-xs text-slate">
          Note: To reorder services with Move Up / Move Down buttons, select a specific Group in the filter above.
        </p>
      )}

      {/* Services Table */}
      <ServicesTable
        services={services}
        groupMap={groupMap}
        loading={loading}
        isReorderEnabled={isReorderEnabled}
        reorderLoading={reorderLoading}
        onMove={handleMove}
        onSelectAction={setActionTarget}
      />

      {/* Pagination Controls */}
      <ServicesPagination
        currentPage={currentPage}
        totalPages={totalPages}
        total={total}
        canPrev={canPrev}
        canNext={canNext}
        onPageChange={handlePageChange}
      />

      {/* Action ConfirmDialog */}
      <ServicesActionDialog
        actionTarget={actionTarget}
        actionLoading={actionLoading}
        onConfirm={handleActionConfirm}
        onCancel={handleCloseActionDialog}
      />
    </div>
  );
}
