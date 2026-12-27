import React, { useState } from 'react';
import {
  NewsCategories,
  NewsCategoryLabels,
  type NewsItem,
  type NewsCategory,
  type NewsStatus,
} from '@site/shared';
import {
  listNewsItems,
  publishNewsItem,
  unpublishNewsItem,
  deleteNewsItem,
  ApiError,
} from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Button, Alert, ConfirmDialog, Select, TextField } from '../components/common/index.js';
import { NewsItemsTable } from './newsroom/NewsItemsTable.js';
import { NewsItemModal } from './newsroom/NewsItemModal.js';

export function NewsroomPage(): React.JSX.Element {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<NewsItem | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<NewsCategory | ''>('');
  const [statusFilter, setStatusFilter] = useState<NewsStatus | ''>('');
  const [searchQuery, setSearchQuery] = useState('');

  // Actions confirm
  const [actionTarget, setActionTarget] = useState<NewsItem | null>(null);
  const [actionType, setActionType] = useState<'publish' | 'unpublish' | 'delete' | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [announcement, setAnnouncement] = useState('');
  const announce = (msg: string) => setAnnouncement(msg);

  const { data, loading, error, retry } = useApiQuery(
    (signal) =>
      listNewsItems(
        {
          category: categoryFilter || undefined,
          status: statusFilter || undefined,
          search: searchQuery.trim() || undefined,
        },
        signal,
      ),
    [categoryFilter, statusFilter, searchQuery],
  );

  const items = data?.data ?? [];

  const handleCreateClick = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const handleEditClick = (item: NewsItem) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const handlePublishClick = (item: NewsItem) => {
    setActionTarget(item);
    setActionType('publish');
  };

  const handleUnpublishClick = (item: NewsItem) => {
    setActionTarget(item);
    setActionType('unpublish');
  };

  const handleDeleteClick = (item: NewsItem) => {
    setActionTarget(item);
    setActionType('delete');
  };

  const handleConfirmAction = async () => {
    if (!actionTarget || !actionType) return;
    setActionLoading(true);
    setActionError(null);

    try {
      if (actionType === 'publish') {
        await publishNewsItem(actionTarget.id);
        announce(`News item "${actionTarget.title}" published successfully.`);
      } else if (actionType === 'unpublish') {
        await unpublishNewsItem(actionTarget.id);
        announce(`News item "${actionTarget.title}" unpublished successfully.`);
      } else if (actionType === 'delete') {
        await deleteNewsItem(actionTarget.id);
        announce(`News item "${actionTarget.title}" deleted.`);
      }
      setActionTarget(null);
      setActionType(null);
      void retry();
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError(`Failed to ${actionType} news item.`);
      }
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Screen reader live announcement region */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink">Newsroom</h1>
          <p className="text-sm text-slate mt-1">
            Curate and manage cybersecurity intelligence, vulnerability advisories, and industry news.
          </p>
        </div>
        <Button variant="primary" onClick={handleCreateClick}>
          New News Item
        </Button>
      </div>

      {actionError ? <Alert variant="danger">{actionError}</Alert> : null}
      {error ? <Alert variant="danger">{error.message}</Alert> : null}

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <TextField
            id="news-search"
            label="Search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, summary, or source..."
          />
        </div>
        <div className="w-full sm:w-48">
          <Select
            id="news-category-filter"
            label="Category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as NewsCategory | '')}
            options={[
              { value: '', label: 'All Categories' },
              ...NewsCategories.map((c) => ({
                value: c,
                label: NewsCategoryLabels[c] || c,
              })),
            ]}
          />
        </div>
        <div className="w-full sm:w-40">
          <Select
            id="news-status-filter"
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as NewsStatus | '')}
            options={[
              { value: '', label: 'All Statuses' },
              { value: 'draft', label: 'Draft' },
              { value: 'published', label: 'Published' },
            ]}
          />
        </div>
      </div>

      {loading && !data ? (
        <div className="py-12 text-center text-sm text-slate">Loading news items...</div>
      ) : (
        <NewsItemsTable
          items={items}
          onEdit={handleEditClick}
          onPublish={handlePublishClick}
          onUnpublish={handleUnpublishClick}
          onDelete={handleDeleteClick}
        />
      )}

      {/* Create / Edit Modal */}
      <NewsItemModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          void retry();
          announce(editingItem ? 'News item updated.' : 'News item created.');
        }}
        item={editingItem}
      />

      {/* Action Confirmation Dialogs */}
      <ConfirmDialog
        isOpen={actionType === 'publish'}
        title="Publish News Item"
        description={`Are you sure you want to publish "${actionTarget?.title}"? It will become visible on the public /newsroom feed.`}
        confirmLabel="Publish Item"
        variant="primary"
        isLoading={actionLoading}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => {
          setActionType(null);
          setActionTarget(null);
        }}
      />

      <ConfirmDialog
        isOpen={actionType === 'unpublish'}
        title="Unpublish News Item"
        description={`Are you sure you want to unpublish "${actionTarget?.title}"? It will be removed from the public /newsroom feed.`}
        confirmLabel="Unpublish Item"
        variant="danger"
        isLoading={actionLoading}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => {
          setActionType(null);
          setActionTarget(null);
        }}
      />

      <ConfirmDialog
        isOpen={actionType === 'delete'}
        title="Delete News Item"
        description={`Are you sure you want to delete "${actionTarget?.title}"? This action cannot be undone.`}
        confirmLabel="Delete Item"
        variant="danger"
        isLoading={actionLoading}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => {
          setActionType(null);
          setActionTarget(null);
        }}
      />
    </div>
  );
}
