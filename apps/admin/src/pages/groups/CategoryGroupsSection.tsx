import React from 'react';
import type { ServiceGroup } from '../../api/client.js';
import { Button } from '../../components/common/index.js';

export interface CategoryGroupsSectionProps {
  title: string;
  groups: ServiceGroup[];
  emptyMessage: string;
  caption: string;
  onEdit: (group: ServiceGroup) => void;
  onDelete: (group: ServiceGroup) => void;
}

export function CategoryGroupsSection({
  title,
  groups,
  emptyMessage,
  caption,
  onEdit,
  onDelete,
}: CategoryGroupsSectionProps): React.JSX.Element {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between border-b border-border pb-2">
        <h2 className="text-lg font-bold text-ink">{title}</h2>
        <span className="text-xs font-semibold px-2 py-0.5 rounded-[var(--radius-badge)] bg-soft-blue text-blue uppercase">
          {groups.length} groups
        </span>
      </div>

      {groups.length === 0 ? (
        <p className="text-sm text-slate italic py-2">{emptyMessage}</p>
      ) : (
        <div className="overflow-x-auto w-full rounded-[var(--radius-card)] border border-border bg-white shadow-xs">
          <table className="w-full text-left text-sm text-ink border-collapse">
            <caption className="sr-only">{caption}</caption>
            <thead className="border-b border-border bg-sand/40 text-xs uppercase font-semibold text-slate">
              <tr>
                <th scope="col" className="px-4 py-3 min-h-[44px]">
                  Name
                </th>
                <th scope="col" className="px-4 py-3 min-h-[44px]">
                  Slug
                </th>
                <th scope="col" className="px-4 py-3 min-h-[44px]">
                  Order
                </th>
                <th scope="col" className="px-4 py-3 min-h-[44px]">
                  Revision
                </th>
                <th scope="col" className="px-4 py-3 min-h-[44px] text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {groups.map((group) => (
                <tr key={group.id} className="hover:bg-cream/50 transition-colors">
                  <td className="px-4 py-3 font-medium text-ink whitespace-nowrap">
                    {group.name}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate whitespace-nowrap">
                    {group.slug}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate whitespace-nowrap">
                    {group.order}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate whitespace-nowrap">
                    rev {group.revision}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => onEdit(group)}
                        className="px-2.5 py-1 text-xs"
                      >
                        Edit
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() => onDelete(group)}
                        className="px-2.5 py-1 text-xs"
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
