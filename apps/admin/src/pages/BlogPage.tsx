import React, { useState } from 'react';
import {
  type Post,
  type BlogCategory,
  type PostStatus,
  BlogCategories,
} from '@site/shared';
import {
  listPosts,
  publishPost,
  unpublishPost,
  deletePost,
  ApiError,
} from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Button, Alert, ConfirmDialog } from '../components/common/index.js';
import { PostsTable } from './blog/PostsTable.js';
import { PostModal } from './blog/PostModal.js';
import { CoverUploadModal } from './blog/CoverUploadModal.js';

export function BlogPage(): React.JSX.Element {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<Post | null>(null);

  const [coverModalOpen, setCoverModalOpen] = useState(false);
  const [coverTarget, setCoverTarget] = useState<Post | null>(null);

  const [actionTarget, setActionTarget] = useState<Post | null>(null);
  const [actionType, setActionType] = useState<'publish' | 'unpublish' | 'delete' | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<BlogCategory | ''>('');
  const [statusFilter, setStatusFilter] = useState<PostStatus | ''>('');
  const [searchFilter, setSearchFilter] = useState('');

  const [announcement, setAnnouncement] = useState('');
  const announce = (msg: string) => setAnnouncement(msg);

  const { data, loading, error, retry } = useApiQuery(
    (signal) =>
      listPosts(
        {
          category: categoryFilter || undefined,
          status: statusFilter || undefined,
          search: searchFilter || undefined,
        },
        signal,
      ),
    [categoryFilter, statusFilter, searchFilter],
  );

  const posts = data?.data ?? [];

  const handleCreateClick = () => {
    setEditingPost(null);
    setModalOpen(true);
  };

  const handleEditClick = (item: Post) => {
    setEditingPost(item);
    setModalOpen(true);
  };

  const handleCoverClick = (item: Post) => {
    setCoverTarget(item);
    setCoverModalOpen(true);
  };

  const handleConfirmAction = async () => {
    if (!actionTarget || !actionType) return;
    setActionLoading(true);
    setActionError(null);

    try {
      if (actionType === 'publish') {
        await publishPost(actionTarget.id);
        announce(`Post "${actionTarget.title}" published successfully.`);
      } else if (actionType === 'unpublish') {
        await unpublishPost(actionTarget.id);
        announce(`Post "${actionTarget.title}" unpublished successfully.`);
      } else if (actionType === 'delete') {
        await deletePost(actionTarget.id);
        announce(`Post "${actionTarget.title}" deleted.`);
      }
      setActionTarget(null);
      setActionType(null);
      void retry();
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError(`Failed to ${actionType} post.`);
      }
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink">Blog Posts</h1>
          <p className="text-sm text-slate mt-1">
            Write, edit, and publish technical insights, security advisories, and articles.
          </p>
        </div>
        <Button variant="primary" onClick={handleCreateClick}>
          New Post
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-white p-3 rounded-card border border-border">
        <div className="w-full sm:w-48">
          <label htmlFor="filter-cat" className="sr-only">Filter by Category</label>
          <select
            id="filter-cat"
            aria-label="Filter by Category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as BlogCategory | '')}
            className="w-full rounded-md border border-border bg-white px-3 py-1.5 text-xs text-ink focus:border-blue focus:outline-none"
          >
            <option value="">All Categories</option>
            {BlogCategories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="w-full sm:w-36">
          <label htmlFor="filter-status" className="sr-only">Filter by Status</label>
          <select
            id="filter-status"
            aria-label="Filter by Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as PostStatus | '')}
            className="w-full rounded-md border border-border bg-white px-3 py-1.5 text-xs text-ink focus:border-blue focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
          </select>
        </div>

        <div className="w-full sm:flex-1">
          <label htmlFor="filter-search" className="sr-only">Search by title or slug</label>
          <input
            id="filter-search"
            type="search"
            placeholder="Search posts..."
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="w-full rounded-md border border-border px-3 py-1.5 text-xs text-ink focus:border-blue focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <Alert variant="danger">
          Failed to load posts.{' '}
          <button onClick={() => void retry()} className="underline font-semibold">Retry</button>
        </Alert>
      )}

      {actionError && (
        <Alert variant="danger">
          {actionError}
        </Alert>
      )}

      {loading && (
        <div role="status" aria-live="polite" className="p-8 text-center text-sm text-slate">
          Loading posts...
        </div>
      )}

      {!loading && (
        <PostsTable
          posts={posts}
          onEdit={handleEditClick}
          onCover={handleCoverClick}
          onPublish={(item) => {
            setActionTarget(item);
            setActionType('publish');
            setActionError(null);
          }}
          onUnpublish={(item) => {
            setActionTarget(item);
            setActionType('unpublish');
            setActionError(null);
          }}
          onDelete={(item) => {
            setActionTarget(item);
            setActionType('delete');
            setActionError(null);
          }}
        />
      )}

      <PostModal
        isOpen={modalOpen}
        post={editingPost}
        onClose={() => setModalOpen(false)}
        onSuccess={() => {
          announce(editingPost ? 'Post updated.' : 'Post created.');
          void retry();
        }}
      />

      <CoverUploadModal
        isOpen={coverModalOpen}
        post={coverTarget}
        onClose={() => setCoverModalOpen(false)}
        onSuccess={() => {
          announce('Cover updated.');
          void retry();
        }}
      />

      <ConfirmDialog
        isOpen={actionType !== null}
        title={
          actionType === 'delete'
            ? 'Delete Blog Post'
            : actionType === 'publish'
            ? 'Publish Blog Post'
            : 'Unpublish Blog Post'
        }
        description={
          actionType === 'delete'
            ? `Are you sure you want to delete "${actionTarget?.title}"? This cannot be undone.`
            : actionType === 'publish'
            ? `Publish "${actionTarget?.title}"? It will become visible on the public website.`
            : `Unpublish "${actionTarget?.title}"? It will be hidden from the public website.`
        }
        confirmLabel={
          actionLoading
            ? 'Working...'
            : actionType === 'delete'
            ? 'Delete'
            : actionType === 'publish'
            ? 'Publish'
            : 'Unpublish'
        }
        cancelLabel="Cancel"
        variant={actionType === 'delete' ? 'danger' : 'primary'}
        isLoading={actionLoading}
        onConfirm={() => {
          void handleConfirmAction();
        }}
        onCancel={() => {
          setActionTarget(null);
          setActionType(null);
        }}
      />
    </div>
  );
}
