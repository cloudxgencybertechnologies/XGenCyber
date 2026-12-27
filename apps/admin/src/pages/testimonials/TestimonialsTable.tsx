import React from 'react';
import type { AdminTestimonial } from '@site/shared';
import { Button } from '../../components/common/index.js';

interface TestimonialsTableProps {
  items: AdminTestimonial[];
  onEdit: (item: AdminTestimonial) => void;
  onPublish: (item: AdminTestimonial) => void;
  onUnpublish: (item: AdminTestimonial) => void;
  onDelete: (item: AdminTestimonial) => void;
}

export function TestimonialsTable({
  items,
  onEdit,
  onPublish,
  onUnpublish,
  onDelete,
}: TestimonialsTableProps): React.JSX.Element {
  if (items.length === 0) {
    return (
      <div className="rounded-card border border-border bg-white p-12 text-center">
        <p className="text-slate text-sm">No testimonials found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-card border border-border bg-white shadow-xs">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Client testimonials management catalog</caption>
        <thead className="border-b border-border bg-cream/30 text-xs uppercase font-semibold text-slate">
          <tr>
            <th scope="col" className="px-4 py-3">Quote</th>
            <th scope="col" className="px-4 py-3">Author / Role</th>
            <th scope="col" className="px-4 py-3">Service</th>
            <th scope="col" className="px-4 py-3">Permission</th>
            <th scope="col" className="px-4 py-3">Featured</th>
            <th scope="col" className="px-4 py-3">Status</th>
            <th scope="col" className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((item) => {
            const isPub = item.status === 'published';
            const quoteSnippet = item.quote.length > 70 ? `${item.quote.slice(0, 70)}…` : item.quote;

            return (
              <tr key={item.id} className="hover:bg-cream/20 transition-colors">
                <td className="px-4 py-3 max-w-xs font-medium text-ink">
                  <p className="line-clamp-2 italic">&ldquo;{quoteSnippet}&rdquo;</p>
                </td>
                <td className="px-4 py-3 text-xs">
                  {item.anonymous ? (
                    <span className="inline-flex items-center rounded-full bg-slate/10 px-2 py-0.5 font-medium text-slate">
                      Anonymous
                    </span>
                  ) : (
                    <div className="font-semibold text-ink">{item.authorName || '—'}</div>
                  )}
                  <div className="text-slate mt-0.5">
                    {item.authorRole}
                    {item.organization ? ` · ${item.organization}` : ''}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-slate">
                  {item.relatedServiceSlug || '—'}
                </td>
                <td className="px-4 py-3 text-xs">
                  {item.permissionConfirmed ? (
                    <span className="inline-flex items-center rounded-full bg-success-bg px-2.5 py-0.5 font-medium text-success-text">
                      Confirmed
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-warn-bg px-2.5 py-0.5 font-medium text-warn-text">
                      Missing
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs">
                  {item.featured ? (
                    <span className="inline-flex items-center rounded-full bg-blue/10 px-2 py-0.5 font-semibold text-blue">
                      ★ Featured
                    </span>
                  ) : (
                    <span className="text-slate">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-medium ${
                      isPub ? 'bg-success-bg text-success-text' : 'bg-cream text-slate'
                    }`}
                  >
                    {isPub ? 'Published' : 'Draft'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <Button variant="ghost" onClick={() => onEdit(item)}>
                      Edit
                    </Button>
                    {isPub ? (
                      <Button variant="ghost" onClick={() => onUnpublish(item)}>
                        Unpublish
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        onClick={() => onPublish(item)}
                        disabled={!item.permissionConfirmed}
                      >
                        Publish
                      </Button>
                    )}
                    <Button
                      variant="danger"
                      onClick={() => onDelete(item)}
                      aria-label={`Delete testimonial from ${item.authorName || 'anonymous author'}`}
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

