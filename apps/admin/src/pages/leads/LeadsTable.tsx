import React from 'react';
import { Link } from 'react-router-dom';
import type { AdminLeadListItem } from '@site/shared';
import { Button } from '../../components/common/index.js';
import { formatStatusBadge } from './leadUtils.js';

export interface LeadsTableProps {
  leads: AdminLeadListItem[];
  searchParamsString: string;
  page: number;
  totalPages: number;
  total: number;
  canPrev: boolean;
  canNext: boolean;
  onPageChange: (newPage: number) => void;
}

export function LeadsTable({
  leads,
  searchParamsString,
  page,
  totalPages,
  total,
  canPrev,
  canNext,
  onPageChange,
}: LeadsTableProps): React.JSX.Element {
  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-white shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Inbound leads and inquiries</caption>
          <thead className="bg-sand/40 border-b border-border text-xs uppercase tracking-wider text-slate">
            <tr>
              <th scope="col" className="px-4 py-3 min-h-[44px]">Name</th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">Email</th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">Category &amp; Service</th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">Status</th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">Notes</th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">Received</th>
              <th scope="col" className="px-4 py-3 min-h-[44px] text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {leads.map((lead) => {
              const badge = formatStatusBadge(lead.status);
              const createdDate = new Date(lead.createdAt);
              return (
                <tr key={lead.id} className="hover:bg-sand/20 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{lead.name}</div>
                    {lead.company && (
                      <div className="text-xs text-slate">{lead.company}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate font-mono text-xs">
                    {lead.email}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-0.5 items-start">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-mono uppercase bg-sand text-slate font-medium">
                        {lead.interestCategory}
                      </span>
                      {lead.serviceTitleSnapshot && (
                        <span className="text-xs text-ink truncate max-w-[200px]" title={lead.serviceTitleSnapshot}>
                          {lead.serviceTitleSnapshot}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs ${badge.className}`}>
                      {lead.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate whitespace-nowrap text-xs font-mono">
                    {lead.noteCount}
                  </td>
                  <td className="px-4 py-3 text-slate whitespace-nowrap text-xs">
                    <time dateTime={createdDate.toISOString()} title={createdDate.toISOString()}>
                      {createdDate.toLocaleDateString()}
                    </time>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Link
                      to={`/leads/${lead.id}`}
                      state={{ from: searchParamsString }}
                      className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-blue hover:text-ink hover:bg-sand rounded-[var(--radius-btn)] transition-colors min-h-[44px]"
                      aria-label={`View details for ${lead.name}`}
                    >
                      View detail
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 p-4 border-t border-border">
        <span className="text-xs sm:text-sm text-slate">
          Page {page} of {totalPages} ({total} total)
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            disabled={!canPrev}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={!canNext}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  );
}
