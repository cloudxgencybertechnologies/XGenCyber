import React from 'react';
import type { Download } from '@site/shared';
import { Button } from '../../components/common/index.js';

interface DownloadsTableProps {
  downloads: Download[];
  onEdit: (download: Download) => void;
  onUpload: (download: Download) => void;
  onPublish: (download: Download) => void;
  onUnpublish: (download: Download) => void;
  onDelete: (download: Download) => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function formatDate(dateStr?: string | Date): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function DownloadsTable({
  downloads,
  onEdit,
  onUpload,
  onPublish,
  onUnpublish,
  onDelete,
}: DownloadsTableProps): React.JSX.Element {
  if (downloads.length === 0) {
    return (
      <div className="rounded-card border border-border bg-white p-12 text-center">
        <p className="text-slate text-sm">No downloads found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-card border border-border bg-white shadow-xs">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Downloads catalog management table</caption>
        <thead className="border-b border-border bg-cream/30 text-xs uppercase font-semibold text-slate">
          <tr>
            <th scope="col" className="px-4 py-3">Title</th>
            <th scope="col" className="px-4 py-3">Category</th>
            <th scope="col" className="px-4 py-3">File Type</th>
            <th scope="col" className="px-4 py-3">Size</th>
            <th scope="col" className="px-4 py-3">Status</th>
            <th scope="col" className="px-4 py-3">Updated</th>
            <th scope="col" className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border text-ink">
          {downloads.map((item) => {
            const isPublished = item.status === 'published';
            const hasFile = Boolean(item.file?.storedName);

            return (
              <tr key={item.id} className="hover:bg-cream/20 transition-colors">
                <td className="px-4 py-3 font-medium">
                  <div>{item.title}</div>
                  <div className="font-mono text-xs text-slate">{item.slug}</div>
                </td>
                <td className="px-4 py-3 capitalize text-slate">
                  {item.category}
                </td>
                <td className="px-4 py-3 font-mono text-xs">
                  {item.file ? item.file.ext.toUpperCase().replace('.', '') : '—'}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate">
                  {formatBytes(item.file?.sizeBytes)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-semibold ${
                      isPublished
                        ? 'bg-success-bg text-success-text'
                        : 'bg-sand text-slate'
                    }`}
                  >
                    {isPublished ? 'Published' : 'Draft'}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-slate">
                  {formatDate(item.updatedAt)}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    <Button
                      variant="ghost"
                      onClick={() => onUpload(item)}
                    >
                      {hasFile ? 'Replace File' : 'Upload'}
                    </Button>
                    {isPublished ? (
                      <Button
                        variant="ghost"
                        onClick={() => onUnpublish(item)}
                      >
                        Unpublish
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        disabled={!hasFile}
                        title={!hasFile ? 'Upload a file before publishing' : undefined}
                        onClick={() => onPublish(item)}
                      >
                        Publish
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      onClick={() => onEdit(item)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => onDelete(item)}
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
