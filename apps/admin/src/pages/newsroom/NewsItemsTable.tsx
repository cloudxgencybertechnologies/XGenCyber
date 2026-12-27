import React from 'react';
import {
  type NewsItem,
  type NewsSeverity,
  NewsCategoryLabels,
  NewsSeverityLabels,
  validateSourceUrl,
} from '@site/shared';
import { Button } from '../../components/common/index.js';

interface NewsItemsTableProps {
  items: NewsItem[];
  onEdit: (item: NewsItem) => void;
  onPublish: (item: NewsItem) => void;
  onUnpublish: (item: NewsItem) => void;
  onDelete: (item: NewsItem) => void;
}

const severityBadgeStyles: Record<NewsSeverity, string> = {
  critical: 'bg-danger-bg text-danger-text',
  high: 'bg-danger-bg text-danger-text',
  medium: 'bg-warn-bg text-warn-text',
  low: 'bg-info-bg text-info-text',
};

function formatDate(dateStr?: string | Date): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function NewsItemsTable({
  items,
  onEdit,
  onPublish,
  onUnpublish,
  onDelete,
}: NewsItemsTableProps): React.JSX.Element {
  if (items.length === 0) {
    return (
      <div className="rounded-card border border-border bg-white p-12 text-center">
        <p className="text-slate text-sm">No news items found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-card border border-border bg-white shadow-xs">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Newsroom feed catalog management table</caption>
        <thead className="border-b border-border bg-cream/30 text-xs uppercase font-semibold text-slate">
          <tr>
            <th scope="col" className="px-4 py-3">Title</th>
            <th scope="col" className="px-4 py-3">Category</th>
            <th scope="col" className="px-4 py-3">Severity</th>
            <th scope="col" className="px-4 py-3">Source</th>
            <th scope="col" className="px-4 py-3">Item Date</th>
            <th scope="col" className="px-4 py-3">Status</th>
            <th scope="col" className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border text-ink">
          {items.map((item) => {
            const isPublished = item.status === 'published';

            return (
              <tr key={item.id} className="hover:bg-cream/20 transition-colors">
                <td className="px-4 py-3 font-medium max-w-xs truncate">
                  <div className="truncate font-semibold text-ink" title={item.title}>
                    {item.title}
                  </div>
                  <div className="font-mono text-xs text-slate truncate" title={item.slug}>
                    {item.slug}
                  </div>
                </td>
                <td className="px-4 py-3 text-slate">
                  {NewsCategoryLabels[item.category] || item.category}
                </td>
                <td className="px-4 py-3 text-xs">
                  {item.severity ? (
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 font-medium ${
                        severityBadgeStyles[item.severity]
                      }`}
                    >
                      {NewsSeverityLabels[item.severity] || item.severity}
                    </span>
                  ) : (
                    <span className="text-slate">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate text-xs max-w-xs truncate" title={item.sourceName}>
                  {validateSourceUrl(item.sourceUrl).valid ? (
                    <a
                      href={item.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="text-blue hover:underline font-medium inline-flex items-center gap-1"
                    >
                      <span>{item.sourceName}</span>
                      <span className="sr-only">(opens in new tab)</span>
                    </a>
                  ) : (
                    <span className="font-medium text-slate">{item.sourceName}</span>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate">
                  {formatDate(item.itemDate)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                      isPublished
                        ? 'bg-success-bg text-success-text'
                        : 'bg-cream text-slate'
                    }`}
                  >
                    {isPublished ? 'Published' : 'Draft'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <Button
                      variant="ghost"
                      className="px-2 py-1 text-xs"
                      onClick={() => onEdit(item)}
                      aria-label={`Edit ${item.title}`}
                    >
                      Edit
                    </Button>

                    {isPublished ? (
                      <Button
                        variant="ghost"
                        className="px-2 py-1 text-xs"
                        onClick={() => onUnpublish(item)}
                        aria-label={`Unpublish ${item.title}`}
                      >
                        Unpublish
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        className="px-2 py-1 text-xs"
                        onClick={() => onPublish(item)}
                        aria-label={`Publish ${item.title}`}
                      >
                        Publish
                      </Button>
                    )}

                    <Button
                      variant="danger"
                      className="px-2 py-1 text-xs"
                      onClick={() => onDelete(item)}
                      aria-label={`Delete ${item.title}`}
                    >
                      Delete
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
