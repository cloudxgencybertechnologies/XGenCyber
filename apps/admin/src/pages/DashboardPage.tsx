import React from 'react';
import { Link } from 'react-router-dom';
import { getDashboard } from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Alert, Button } from '../components/common/index.js';
import { AuthContext } from '../auth/AuthContext.js';
import { useInAppShell } from '../components/layout/AppShell.js';
import { COMPANY_NAME } from '../config/site.js';

export function DashboardPage(): React.JSX.Element {
  const inAppShell = useInAppShell();
  const auth = React.useContext(AuthContext);
  const user = auth?.user;
  const logout = auth?.logout;

  const { data, loading, error, errorMessage, retry } = useApiQuery(
    (signal) => getDashboard(signal),
    [],
    { enabled: inAppShell },
  );

  if (!inAppShell) {
    return (
      <div className="min-h-screen bg-cream text-ink">
        <header className="border-b border-border bg-white px-6 py-4 shadow-xs">
          <div className="mx-auto flex max-w-7xl items-center justify-between">
            <div className="flex items-center space-x-4">
              <h1 className="text-xl font-bold tracking-tight text-ink">{COMPANY_NAME} Admin</h1>
              <span className="rounded-[var(--radius-badge)] bg-soft-blue px-2 py-0.5 text-xs font-semibold text-blue">
                {user?.role?.toUpperCase()}
              </span>
            </div>

            <div className="flex items-center space-x-4">
              <span className="text-sm text-slate">{user?.email}</span>
              <button
                type="button"
                onClick={() => void logout?.()}
                className="rounded-[var(--radius-btn)] border border-border bg-white px-3 py-1.5 min-h-[44px] text-xs font-medium text-slate hover:bg-cream focus-visible:outline-2 focus-visible:outline-blue cursor-pointer"
              >
                Sign out
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-6 py-10">
          <div className="rounded-[var(--radius-card)] border border-border bg-white p-8 shadow-xs">
            <h2 className="text-2xl font-bold tracking-tight text-ink">Dashboard (Placeholder)</h2>
            <p className="mt-2 text-sm text-slate">
              Milestone M8a Foundation established. Navigation shell, metrics, services, and leads management will be assembled in milestones M8c-M8g.
            </p>

            <div className="mt-6 rounded-[var(--radius-btn)] border border-border bg-cream p-4 text-xs font-mono text-slate">
              Current Authenticated User ID: {user?.id}
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="border-b border-border pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-ink">Dashboard</h1>
        <p className="mt-1 text-sm text-slate">
          Key operational metrics and recent administrative activity.
        </p>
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

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-8" role="status" aria-busy="true">
          <span className="sr-only">Loading dashboard metrics...</span>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-28 rounded-[var(--radius-card)] border border-border bg-white p-5 animate-pulse"
              >
                <div className="h-4 w-24 bg-sand rounded mb-3" />
                <div className="h-8 w-16 bg-sand rounded" />
              </div>
            ))}
          </div>

          <div className="rounded-[var(--radius-card)] border border-border bg-white p-6 animate-pulse">
            <div className="h-5 w-40 bg-sand rounded mb-4" />
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-10 bg-sand/60 rounded" />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Success Metrics Cards & Activity */}
      {!loading && !error && data && (
        <div className="space-y-8">
          {/* Metrics Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* New Leads */}
            <Link
              to="/leads"
              className="group block rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs transition hover:border-blue hover:shadow-sm focus-visible:outline-2 focus-visible:outline-blue"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate group-hover:text-ink">
                  New Leads
                </span>
                <span className="text-xs text-blue group-hover:underline">View</span>
              </div>
              <div className="mt-2 text-3xl font-bold tracking-tight text-ink">
                {data.data.newLeads}
              </div>
            </Link>

            {/* Leads Last 30 Days */}
            <Link
              to="/leads"
              className="group block rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs transition hover:border-blue hover:shadow-sm focus-visible:outline-2 focus-visible:outline-blue"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate group-hover:text-ink">
                  Leads (30 Days)
                </span>
                <span className="text-xs text-blue group-hover:underline">View</span>
              </div>
              <div className="mt-2 text-3xl font-bold tracking-tight text-ink">
                {data.data.leadsLast30Days}
              </div>
            </Link>

            {/* Published Services */}
            <Link
              to="/services"
              className="group block rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs transition hover:border-blue hover:shadow-sm focus-visible:outline-2 focus-visible:outline-blue"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate group-hover:text-ink">
                  Published Services
                </span>
                <span className="text-xs text-blue group-hover:underline">View</span>
              </div>
              <div className="mt-2 text-3xl font-bold tracking-tight text-ink">
                {data.data.servicesByStatus.published}
              </div>
            </Link>

            {/* Draft Services */}
            <Link
              to="/services"
              className="group block rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs transition hover:border-blue hover:shadow-sm focus-visible:outline-2 focus-visible:outline-blue"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-slate group-hover:text-ink">
                  Draft Services
                </span>
                <span className="text-xs text-blue group-hover:underline">View</span>
              </div>
              <div className="mt-2 text-3xl font-bold tracking-tight text-ink">
                {data.data.servicesByStatus.draft}
              </div>
            </Link>
          </div>

          {/* Recent Audit Activity */}
          <div className="rounded-[var(--radius-card)] border border-border bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
              <h2 className="text-lg font-semibold text-ink">Recent Audit Activity</h2>
              <Link
                to="/audit-logs"
                className="text-xs font-medium text-blue hover:underline min-h-[44px] inline-flex items-center"
              >
                View full audit log &rarr;
              </Link>
            </div>

            {data.data.recentAudit.length === 0 ? (
              <p className="text-sm text-slate py-4">No recent audit events recorded.</p>
            ) : (
              <ul className="divide-y divide-border">
                {data.data.recentAudit.map((event, idx) => {
                  const dateObj = event.at instanceof Date ? event.at : new Date(event.at);
                  const isoString = dateObj.toISOString();
                  const localString = dateObj.toLocaleString();

                  return (
                    <li
                      key={idx}
                      className="flex flex-col sm:flex-row sm:items-center justify-between py-3 gap-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-[var(--radius-badge)] bg-sand text-ink">
                          {event.action}
                        </span>
                        <span className="text-xs text-slate">on {event.entityType}</span>
                      </div>
                      <time
                        dateTime={isoString}
                        title={isoString}
                        className="text-xs text-slate shrink-0"
                      >
                        {localString}
                      </time>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
