import React from 'react';
import type { GalleryItem } from '@site/shared';
import { GalleryCategoryLabels } from '@site/shared';
import { Button } from '../../components/common/index.js';

interface GalleryTableProps {
  items: GalleryItem[];
  onEdit: (item: GalleryItem) => void;
  onPublish: (item: GalleryItem) => void;
  onUnpublish: (item: GalleryItem) => void;
  onDelete: (item: GalleryItem) => void;
}

export function GalleryTable({
  items,
  onEdit,
  onPublish,
  onUnpublish,
  onDelete,
}: GalleryTableProps): React.JSX.Element {
  if (items.length === 0) {
    return (
      <div className="rounded-card border border-border bg-white p-12 text-center">
        <p className="text-slate text-sm">No gallery items found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-card border border-border bg-white shadow-xs">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Gallery management catalog</caption>
        <thead className="border-b border-border bg-cream/30 text-xs uppercase font-semibold text-slate">
          <tr>
            <th scope="col" className="px-4 py-3">Photo</th>
            <th scope="col" className="px-4 py-3">Title / Caption</th>
            <th scope="col" className="px-4 py-3">Category</th>
            <th scope="col" className="px-4 py-3">Date</th>
            <th scope="col" className="px-4 py-3">People</th>
            <th scope="col" className="px-4 py-3">Status</th>
            <th scope="col" className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((item) => {
            const isPub = item.status === 'published';
            const categoryLabel = GalleryCategoryLabels[item.category] || item.category;

            return (
              <tr key={item.id} className="hover:bg-cream/20 transition-colors">
                {/* Thumbnail */}
                <td className="px-4 py-3">
                  <div className="h-14 w-20 rounded-md border border-border overflow-hidden bg-cream flex items-center justify-center shrink-0">
                    {item.image && isPub ? (
                      <img
                        src={`/api/v1/public/gallery/${item.id}/image`}
                        alt={item.image.alt || item.title}
                        className="h-full w-full object-cover"
                      />
                    ) : item.image ? (
                      <span className="text-[10px] text-blue font-semibold uppercase">Photo Set</span>
                    ) : (
                      <span className="text-[10px] text-slate font-mono">No Image</span>
                    )}
                  </div>
                </td>

                {/* Title & Caption */}
                <td className="px-4 py-3 max-w-xs">
                  <div className="font-semibold text-ink line-clamp-1">{item.title}</div>
                  {item.caption && (
                    <div className="text-xs text-slate mt-0.5 line-clamp-1">{item.caption}</div>
                  )}
                  {item.image && (
                    <div className="text-[11px] text-slate font-mono mt-0.5">
                      {item.image.width}×{item.image.height}px · {(item.image.sizeBytes / 1024).toFixed(0)}KB
                    </div>
                  )}
                </td>

                {/* Category */}
                <td className="px-4 py-3 text-xs">
                  <span className="inline-flex items-center rounded-full bg-soft-blue px-2.5 py-0.5 font-medium text-navy border border-border">
                    {categoryLabel}
                  </span>
                </td>

                {/* Date */}
                <td className="px-4 py-3 text-xs text-slate font-mono whitespace-nowrap">
                  {item.itemDate || '—'}
                </td>

                {/* People & Consent */}
                <td className="px-4 py-3 text-xs">
                  {item.showsPeople ? (
                    item.peoplePermissionConfirmed ? (
                      <span className="inline-flex items-center rounded-full bg-success-bg px-2 py-0.5 font-medium text-success-text">
                        Confirmed
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-danger-bg px-2 py-0.5 font-medium text-danger-text">
                        Unconfirmed
                      </span>
                    )
                  ) : (
                    <span className="text-slate">No</span>
                  )}
                </td>

                {/* Status */}
                <td className="px-4 py-3 text-xs">
                  {isPub ? (
                    <span className="inline-flex items-center rounded-full bg-success-bg px-2.5 py-0.5 font-medium text-success-text">
                      Published
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-slate/10 px-2.5 py-0.5 font-medium text-slate">
                      Draft
                    </span>
                  )}
                </td>

                {/* Actions */}
                <td className="px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => onEdit(item)}>
                      Edit
                    </Button>
                    {isPub ? (
                      <Button variant="secondary" className="px-2 py-1 text-xs" onClick={() => onUnpublish(item)}>
                        Unpublish
                      </Button>
                    ) : (
                      <Button variant="primary" className="px-2 py-1 text-xs" onClick={() => onPublish(item)}>
                        Publish
                      </Button>
                    )}
                    <Button variant="danger" className="px-2 py-1 text-xs" onClick={() => onDelete(item)}>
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

