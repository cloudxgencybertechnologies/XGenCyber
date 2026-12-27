import React, { useState } from 'react';
import {
  type GalleryItem,
  type GalleryStatus,
  type GalleryCategory,
  GalleryCategories,
  GalleryCategoryLabels,
  validateGalleryPublishReadiness,
} from '@site/shared';
import {
  listGalleryItems,
  publishGalleryItem,
  unpublishGalleryItem,
  deleteGalleryItem,
  ApiError,
} from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Button, Alert, ConfirmDialog, Select, TextField } from '../components/common/index.js';
import { GalleryTable } from './gallery/GalleryTable.js';
import { GalleryModal } from './gallery/GalleryModal.js';

export function GalleryPage(): React.JSX.Element {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GalleryItem | null>(null);

  const [statusFilter, setStatusFilter] = useState<GalleryStatus | ''>('');
  const [categoryFilter, setCategoryFilter] = useState<GalleryCategory | ''>('');
  const [searchQuery, setSearchQuery] = useState('');

  const [actionTarget, setActionTarget] = useState<GalleryItem | null>(null);
  const [actionType, setActionType] = useState<'publish' | 'unpublish' | 'delete' | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [announcement, setAnnouncement] = useState('');
  const announce = (msg: string) => setAnnouncement(msg);

  const { data, loading, error, retry } = useApiQuery(
    (signal) =>
      listGalleryItems(
        {
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          search: searchQuery.trim() || undefined,
        },
        signal,
      ),
    [statusFilter, categoryFilter, searchQuery],
  );

  const items = data?.data ?? [];

  const handleCreateClick = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const handleEditClick = (item: GalleryItem) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const handlePublishClick = (item: GalleryItem) => {
    const readiness = validateGalleryPublishReadiness(item);
    if (!readiness.ready) {
      setActionError(`Cannot publish: ${readiness.errors.join(' ')}`);
      return;
    }
    setActionError(null);
    setActionTarget(item);
    setActionType('publish');
  };

  const handleUnpublishClick = (item: GalleryItem) => {
    setActionError(null);
    setActionTarget(item);
    setActionType('unpublish');
  };

  const handleDeleteClick = (item: GalleryItem) => {
    setActionError(null);
    setActionTarget(item);
    setActionType('delete');
  };

  const handleConfirmAction = async () => {
    if (!actionTarget || !actionType) return;
    setActionLoading(true);
    setActionError(null);

    try {
      if (actionType === 'publish') {
        await publishGalleryItem(actionTarget.id);
        announce(`Gallery photo "${actionTarget.title}" published`);
      } else if (actionType === 'unpublish') {
        await unpublishGalleryItem(actionTarget.id);
        announce(`Gallery photo "${actionTarget.title}" unpublished`);
      } else if (actionType === 'delete') {
        await deleteGalleryItem(actionTarget.id);
        announce(`Gallery photo "${actionTarget.title}" deleted`);
      }
      setActionTarget(null);
      setActionType(null);
      await retry();
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError(`Failed to ${actionType} gallery photo`);
      }
    } finally {
      setActionLoading(false);
    }
  };

  const categoryFilterOptions = [
    { value: '', label: 'All Categories' },
    ...GalleryCategories.map((c) => ({ value: c, label: GalleryCategoryLabels[c] || c })),
  ];

  const statusFilterOptions = [
    { value: '', label: 'All Statuses' },
    { value: 'draft', label: 'Draft' },
    { value: 'published', label: 'Published' },
  ];

  return (
    <div className="space-y-6">
      {announcement && <div role="status" aria-live="polite" className="sr-only">{announcement}</div>}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-serif font-bold text-ink">Gallery Management</h1>
          <p className="text-sm text-slate mt-1">Manage company photographs, events, team, and workshop galleries.</p>
        </div>
        <Button variant="primary" onClick={handleCreateClick}>
          Add Photo
        </Button>
      </div>

      {actionError && <Alert variant="danger">{actionError}</Alert>}
      {error && <Alert variant="danger">Failed to load gallery items: {error.message}</Alert>}

      {/* Filters Bar */}
      <div className="rounded-card border border-border bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <TextField
            id="gallery-search"
            label="Search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, caption, or alt text..."
          />
          <Select
            id="gallery-category-filter"
            label="Filter Category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as GalleryCategory | '')}
            options={categoryFilterOptions}
          />
          <Select
            id="gallery-status-filter"
            label="Filter Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as GalleryStatus | '')}
            options={statusFilterOptions}
          />
        </div>
      </div>

      {loading && !data ? (
        <div className="p-8 text-center text-sm font-medium text-slate animate-pulse">Loading gallery items...</div>
      ) : (
        <GalleryTable
          items={items}
          onEdit={handleEditClick}
          onPublish={handlePublishClick}
          onUnpublish={handleUnpublishClick}
          onDelete={handleDeleteClick}
        />
      )}

      {/* Create / Edit Modal */}
      <GalleryModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={async () => {
          announce('Gallery photo saved');
          await retry();
        }}
        item={editingItem}
      />

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        isOpen={actionType !== null && actionTarget !== null}
        title={
          actionType === 'publish'
            ? 'Publish Gallery Photo'
            : actionType === 'unpublish'
              ? 'Unpublish Gallery Photo'
              : 'Delete Gallery Photo'
        }
        description={
          actionType === 'publish'
            ? `Publish "${actionTarget?.title}" to the public gallery?`
            : actionType === 'unpublish'
              ? `Unpublish "${actionTarget?.title}"? It will no longer be visible on the public site.`
              : `Permanently delete "${actionTarget?.title}"? Its image file will be deleted from disk.`
        }
        confirmLabel={
          actionType === 'publish'
            ? 'Publish'
            : actionType === 'unpublish'
              ? 'Unpublish'
              : 'Delete'
        }
        variant={actionType === 'delete' ? 'danger' : 'primary'}
        isLoading={actionLoading}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          setActionTarget(null);
          setActionType(null);
          setActionError(null);
        }}
      />
    </div>
  );
}

