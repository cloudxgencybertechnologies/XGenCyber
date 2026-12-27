import React from 'react';
import type { AdminServiceListItem, ServiceGroup } from '../../api/client.js';
import type { ActionTarget } from './types.js';
import { ServiceRowActions } from './ServiceRowActions.js';

export interface ServicesTableProps {
  services: AdminServiceListItem[];
  groupMap: Map<string, ServiceGroup>;
  loading: boolean;
  isReorderEnabled: boolean;
  reorderLoading: boolean;
  onMove: (index: number, direction: 'up' | 'down') => void;
  onSelectAction: (target: ActionTarget) => void;
}

export function ServicesTable({
  services,
  groupMap,
  loading,
  isReorderEnabled,
  reorderLoading,
  onMove,
  onSelectAction,
}: ServicesTableProps): React.JSX.Element {
  return (
    <div className="overflow-x-auto w-full rounded-[var(--radius-card)] border border-border bg-white shadow-xs">
      <table className="w-full text-left text-sm text-ink border-collapse">
        <caption className="sr-only">Services List</caption>
        <thead className="border-b border-border bg-sand/40 text-xs uppercase font-semibold text-slate">
          <tr>
            <th scope="col" className="px-4 py-3 min-h-[44px]">
              Title
            </th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">
              Category
            </th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">
              Group
            </th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">
              Status
            </th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">
              Order
            </th>
            <th scope="col" className="px-4 py-3 min-h-[44px]">
              Updated
            </th>
            <th scope="col" className="px-4 py-3 min-h-[44px] text-right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {loading && (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate">
                Loading services...
              </td>
            </tr>
          )}

          {!loading && services.length === 0 && (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate">
                No services found matching current filters.
              </td>
            </tr>
          )}

          {!loading &&
            services.map((svc, index) => {
              const groupObj = groupMap.get(svc.group);
              const groupName = groupObj ? groupObj.name : svc.group;
              const updatedIso = svc.updatedAt
                ? new Date(svc.updatedAt).toISOString()
                : svc.createdAt
                  ? new Date(svc.createdAt).toISOString()
                  : '';
              const updatedText = svc.updatedAt
                ? new Date(svc.updatedAt).toLocaleDateString()
                : svc.createdAt
                  ? new Date(svc.createdAt).toLocaleDateString()
                  : '—';

              return (
                <tr key={svc.id} className="hover:bg-cream/50 transition-colors">
                  <td className="px-4 py-3 font-medium text-ink whitespace-nowrap">
                    {svc.title}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate whitespace-nowrap">
                    {svc.category === 'security' ? 'Security' : 'AI Solutions'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate whitespace-nowrap">
                    {groupName}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {svc.status === 'published' ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-semibold bg-success-bg text-success-text">
                        Published
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-semibold bg-sand text-slate">
                        Draft
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate whitespace-nowrap">
                    {svc.order}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate whitespace-nowrap">
                    {updatedIso ? (
                      <time dateTime={updatedIso} title={updatedIso}>
                        {updatedText}
                      </time>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <ServiceRowActions
                      service={svc}
                      index={index}
                      total={services.length}
                      isReorderEnabled={isReorderEnabled}
                      reorderLoading={reorderLoading}
                      onMove={onMove}
                      onSelectAction={onSelectAction}
                    />
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
    </div>
  );
}
