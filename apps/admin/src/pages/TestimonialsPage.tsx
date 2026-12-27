import React, { useState } from 'react';
import type { AdminTestimonial, TestimonialStatus } from '@site/shared';
import {
  listTestimonials,
  publishTestimonial,
  unpublishTestimonial,
  deleteTestimonial,
  listServices,
  ApiError,
} from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Button, Alert, ConfirmDialog, Select, TextField } from '../components/common/index.js';
import { TestimonialsTable } from './testimonials/TestimonialsTable.js';
import { TestimonialModal } from './testimonials/TestimonialModal.js';

export function TestimonialsPage(): React.JSX.Element {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AdminTestimonial | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<TestimonialStatus | ''>('');
  const [searchQuery, setSearchQuery] = useState('');

  // Actions confirm
  const [actionTarget, setActionTarget] = useState<AdminTestimonial | null>(null);
  const [actionType, setActionType] = useState<'publish' | 'unpublish' | 'delete' | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [announcement, setAnnouncement] = useState('');
  const announce = (msg: string) => setAnnouncement(msg);

  const { data, loading, error, retry } = useApiQuery(
    (signal) =>
      listTestimonials(
        {
          status: statusFilter || undefined,
          search: searchQuery.trim() || undefined,
        },
        signal,
      ),
    [statusFilter, searchQuery],
  );

  const servicesQuery = useApiQuery((signal) => listServices(undefined, signal), []);
  const services = (servicesQuery.data?.data || []).map((s) => ({ slug: s.slug, title: s.title }));

  const items = data?.data ?? [];

  const handleCreateClick = () => {
    setEditingItem(null);
    setModalOpen(true);
  };

  const handleEditClick = (item: AdminTestimonial) => {
    setEditingItem(item);
    setModalOpen(true);
  };

  const handlePublishClick = (item: AdminTestimonial) => {
    setActionTarget(item);
    setActionType('publish');
  };

  const handleUnpublishClick = (item: AdminTestimonial) => {
    setActionTarget(item);
    setActionType('unpublish');
  };

  const handleDeleteClick = (item: AdminTestimonial) => {
    setActionTarget(item);
    setActionType('delete');
  };

  const handleConfirmAction = async () => {
    if (!actionTarget || !actionType) return;
    setActionLoading(true);
    setActionError(null);

    try {
      if (actionType === 'publish') {
        await publishTestimonial(actionTarget.id);
        announce(`Testimonial from "${actionTarget.authorName || 'anonymous'}" published.`);
      } else if (actionType === 'unpublish') {
        await unpublishTestimonial(actionTarget.id);
        announce(`Testimonial unpublished.`);
      } else if (actionType === 'delete') {
        await deleteTestimonial(actionTarget.id);
        announce(`Testimonial deleted.`);
      }
      setActionTarget(null);
      setActionType(null);
      void retry();
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else if (err instanceof Error) {
        setActionError(err.message);
      } else {
        setActionError('Failed to complete action.');
      }
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {announcement && <div role="status" aria-live="polite" className="sr-only">{announcement}</div>}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink">Client Testimonials</h1>
          <p className="text-sm text-slate mt-1">
            Manage client testimonials published with explicit written permission.
          </p>
        </div>
        <Button variant="primary" onClick={handleCreateClick}>
          New Testimonial
        </Button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-4 items-center bg-white p-4 rounded-card border border-border shadow-xs">
        <div className="w-full sm:w-48">
          <Select
            id="testimonials-status-filter"
            label="Filter by Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as TestimonialStatus | '')}
            options={[
              { label: 'All Statuses', value: '' },
              { label: 'Draft', value: 'draft' },
              { label: 'Published', value: 'published' },
            ]}
          />
        </div>

        <div className="w-full sm:flex-1">
          <TextField
            id="testimonials-search"
            label="Search Testimonials"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by quote, author name, role, or organization..."
          />
        </div>
      </div>

      {error && (
        <Alert variant="danger" className="mb-4">
          Failed to load testimonials: {error.message}
          <Button variant="ghost" onClick={() => void retry()} className="ml-2">
            Retry
          </Button>
        </Alert>
      )}

      {actionError && (
        <Alert variant="danger" className="mb-4">
          Action failed: {actionError}
        </Alert>
      )}

      {loading ? (
        <div className="p-12 text-center text-sm text-slate" role="status">
          Loading testimonials...
        </div>
      ) : (
        <TestimonialsTable
          items={items}
          onEdit={handleEditClick}
          onPublish={handlePublishClick}
          onUnpublish={handleUnpublishClick}
          onDelete={handleDeleteClick}
        />
      )}

      {modalOpen && (
        <TestimonialModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onSaved={() => {
            void retry();
          }}
          item={editingItem}
          services={services}
        />
      )}

      {actionTarget && actionType && (
        <ConfirmDialog
          isOpen={Boolean(actionTarget && actionType)}
          title={
            actionType === 'delete'
              ? 'Delete Testimonial'
              : actionType === 'publish'
                ? 'Publish Testimonial'
                : 'Unpublish Testimonial'
          }
          description={
            actionType === 'delete'
              ? `Are you sure you want to permanently delete this testimonial? This action cannot be undone.`
              : actionType === 'publish'
                ? `Publish this testimonial to the public website?`
                : `Unpublish this testimonial? It will immediately be hidden from the public website.`
          }
          confirmLabel={
            actionType === 'delete'
              ? 'Delete'
              : actionType === 'publish'
                ? 'Publish'
                : 'Unpublish'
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
      )}
    </div>
  );
}

