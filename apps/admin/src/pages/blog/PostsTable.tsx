import React from 'react';
import type { Post } from '@site/shared';
import { Button } from '../../components/common/index.js';

export interface PostsTableProps {
  posts: Post[];
  onEdit: (post: Post) => void;
  onCover: (post: Post) => void;
  onPublish: (post: Post) => void;
  onUnpublish: (post: Post) => void;
  onDelete: (post: Post) => void;
}

function formatDate(dateStr?: string | Date | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function PostsTable({
  posts,
  onEdit,
  onCover,
  onPublish,
  onUnpublish,
  onDelete,
}: PostsTableProps): React.JSX.Element {
  if (posts.length === 0) {
    return (
      <div className="rounded-card border border-border bg-white p-12 text-center">
        <p className="text-slate text-sm">No blog posts found.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-card border border-border bg-white shadow-xs">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Blog posts management table</caption>
        <thead className="border-b border-border bg-cream/30 text-xs uppercase font-semibold text-slate">
          <tr>
            <th scope="col" className="px-4 py-3">Title</th>
            <th scope="col" className="px-4 py-3">Category</th>
            <th scope="col" className="px-4 py-3">Cover</th>
            <th scope="col" className="px-4 py-3">Status</th>
            <th scope="col" className="px-4 py-3">Published</th>
            <th scope="col" className="px-4 py-3">Updated</th>
            <th scope="col" className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border text-ink">
          {posts.map((post) => {
            const isPublished = post.status === 'published';
            const hasCover = Boolean(post.coverImage?.storedName);

            return (
              <tr key={post.id} className="hover:bg-cream/20 transition-colors">
                <td className="px-4 py-3 font-medium">
                  <div>{post.title}</div>
                  <div className="font-mono text-xs text-slate">{post.slug}</div>
                </td>
                <td className="px-4 py-3 capitalize text-slate">
                  {post.category.replace(/-/g, ' ')}
                </td>
                <td className="px-4 py-3 text-xs">
                  {hasCover ? (
                    <span className="text-blue font-medium" title={post.coverImage?.alt}>
                      Cover set
                    </span>
                  ) : (
                    <span className="text-slate">None</span>
                  )}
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
                  {formatDate(post.publishedAt)}
                </td>
                <td className="px-4 py-3 text-xs text-slate">
                  {formatDate(post.updatedAt)}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    <Button
                      variant="ghost"
                      onClick={() => onCover(post)}
                    >
                      {hasCover ? 'Cover' : 'Add Cover'}
                    </Button>
                    {isPublished ? (
                      <Button
                        variant="ghost"
                        onClick={() => onUnpublish(post)}
                      >
                        Unpublish
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        onClick={() => onPublish(post)}
                      >
                        Publish
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      onClick={() => onEdit(post)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => onDelete(post)}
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

