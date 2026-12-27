import React from 'react';
import type { AdminAuditLogItem } from '@site/shared';

export function formatAuditSummary(log: AdminAuditLogItem): string {
  if (!log.changes || log.changes.length === 0) {
    return '—';
  }

  return log.changes
    .map((change) => {
      if (change.to !== undefined && change.to !== null) {
        const fromStr = change.from != null ? String(change.from) : 'none';
        const toStr = String(change.to);
        return `${change.field}: ${fromStr} → ${toStr}`;
      }
      return change.field;
    })
    .join('; ');
}

export interface AuditLogsTableProps {
  loading: boolean;
  error: boolean;
  logs: AdminAuditLogItem[];
}

export function AuditLogsTable({ loading, error, logs }: AuditLogsTableProps): React.JSX.Element {
  return (
    <div className="overflow-x-auto w-full rounded-[var(--radius-card)] border border-border bg-white shadow-xs">
      <table className="w-full text-left text-sm text-ink border-collapse">
        <caption className="sr-only">Audit Log Records</caption>
        <thead className="border-b border-border bg-sand/40 text-xs uppercase font-semibold text-slate">
          <tr>
            <th scope="col" className="px-4 py-3 min-h-[44px]">
              Time
            </th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">
              Actor
            </th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">
              Action
            </th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">
              Entity
            </th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">
              Summary
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {/* Loading Skeleton Rows */}
          {loading && (
            <>
              {[1, 2, 3, 4, 5].map((i) => (
                <tr key={i} className="animate-pulse" aria-busy="true">
                  <td className="px-4 py-3">
                    <div className="h-4 w-28 bg-sand rounded" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-4 w-24 bg-sand rounded" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-4 w-20 bg-sand rounded" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-4 w-24 bg-sand rounded" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-4 w-32 bg-sand rounded" />
                  </td>
                </tr>
              ))}
            </>
          )}

          {/* Empty State */}
          {!loading && !error && logs.length === 0 && (
            <tr>
              <td colSpan={5} className="p-8 text-center text-sm text-slate">
                No audit log entries found matching your criteria.
              </td>
            </tr>
          )}

          {/* Real Data Rows */}
          {!loading &&
            !error &&
            logs.map((log) => {
              const dateObj = log.at instanceof Date ? log.at : new Date(log.at);
              const isoString = dateObj.toISOString();
              const localString = dateObj.toLocaleString();
              const entityText = `${log.entityType}${log.entityId ? ` (${log.entityId})` : ''}`;
              const summaryText = formatAuditSummary(log);

              return (
                <tr key={log.id} className="hover:bg-cream/50 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-slate whitespace-nowrap">
                    <time dateTime={isoString} title={isoString}>
                      {localString}
                    </time>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-ink whitespace-nowrap">
                    {log.actor ? (
                      <>
                        <span aria-hidden="true">{log.actor.slice(0, 8)}</span>
                        <span className="sr-only">{log.actor}</span>
                      </>
                    ) : (
                      'System'
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-[var(--radius-badge)] bg-sand text-ink">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate whitespace-nowrap">
                    {entityText}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate max-w-md truncate">
                    {summaryText}
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
    </div>
  );
}
