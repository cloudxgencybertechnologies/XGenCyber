import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  listFaqs,
  deleteFaq,
  ApiError,
  type Faq,
  type FaqScope,
} from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Alert, Button, ConfirmDialog, Select } from '../components/common/index.js';
import { FaqModal } from './faqs/FaqModal.js';
import { ErrorCodes } from '@site/shared';

const VALID_SCOPES: readonly FaqScope[] = ['home', 'company', 'contact'];

export function FaqsPage(): React.JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawScope = searchParams.get('scope') || '';
  const activeScope: FaqScope | undefined = VALID_SCOPES.includes(rawScope as FaqScope)
    ? (rawScope as FaqScope)
    : undefined;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<Faq | null>(null);
  const [modalKey, setModalKey] = useState(0);

  // Delete state
  const [faqToDelete, setFaqToDelete] = useState<Faq | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Accessible live announcements
  const [announcement, setAnnouncement] = useState('');
  const announce = (msg: string) => setAnnouncement(msg);

  const { data, loading, error, retry } = useApiQuery(
    (signal) => listFaqs(activeScope, signal),
    [activeScope],
  );

  const faqs = data?.data ?? [];

  const handleScopeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextScope = e.target.value;
    const next = new URLSearchParams(searchParams);
    if (nextScope && VALID_SCOPES.includes(nextScope as FaqScope)) {
      next.set('scope', nextScope);
    } else {
      next.delete('scope');
    }
    setSearchParams(next);
  };

  const handleOpenCreate = () => {
    setEditingFaq(null);
    setModalKey((k) => k + 1);
    setModalOpen(true);
  };

  const handleOpenEdit = (faq: Faq) => {
    setEditingFaq(faq);
    setModalKey((k) => k + 1);
    setModalOpen(true);
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setEditingFaq(null);
  };

  const handleModalSuccess = (faq: Faq, isEdit: boolean) => {
    setModalOpen(false);
    setEditingFaq(null);
    announce(`FAQ "${faq.question}" ${isEdit ? 'updated' : 'created'}`);
    retry();
  };

  const handleDeletePrompt = (faq: Faq) => {
    setDeleteError(null);
    setFaqToDelete(faq);
  };

  const handleDeleteConfirm = async () => {
    if (!faqToDelete) return;
    setDeleteLoading(true);
    setDeleteError(null);
    try {
      await deleteFaq(faqToDelete.id, faqToDelete.revision);
      announce(`FAQ "${faqToDelete.question}" deleted`);
      setFaqToDelete(null);
      retry();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 404 || err.code === ErrorCodes.NOT_FOUND) {
          setDeleteError('This FAQ no longer exists');
          retry();
        } else if (err.status === 409 || err.code === ErrorCodes.CONFLICT) {
          setDeleteError('This FAQ was changed by someone else. Please reload and try again.');
          retry();
        } else if (err.status === 429) {
          const retrySec = err.retryAfterSeconds;
          setDeleteError(
            retrySec !== null && retrySec !== undefined
              ? `Too many requests. Try again in ${retrySec} seconds.`
              : 'Too many requests. Please wait a moment and try again.',
          );
        } else {
          setDeleteError(err.message || 'Failed to delete FAQ');
        }
      } else {
        setDeleteError('An unexpected error occurred while deleting');
      }
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-serif text-ink">FAQ</h1>
          <p className="text-sm text-slate mt-1">
            Manage questions and answers displayed across the public site.
          </p>
        </div>
        <Button variant="primary" onClick={handleOpenCreate}>
          New FAQ
        </Button>
      </div>

      <p className="text-xs text-slate">
        Only Published FAQs appear on the public site. Lower order shows first.
      </p>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-end gap-4 max-w-xs">
        <Select
          id="faq-scope-filter"
          label="Filter by scope"
          value={activeScope || ''}
          onChange={handleScopeChange}
          options={[
            { value: '', label: 'All scopes' },
            { value: 'home', label: 'Home' },
            { value: 'company', label: 'Company' },
            { value: 'contact', label: 'Contact' },
          ]}
        />
      </div>

      {deleteError && <Alert variant="danger">{deleteError}</Alert>}

      {error && (
        <div className="space-y-4">
          <Alert variant="danger">
            {error.message || 'Failed to load FAQs'}
          </Alert>
          <div>
            <Button variant="secondary" onClick={retry}>
              Retry
            </Button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto w-full rounded-[var(--radius-card)] border border-border bg-white shadow-xs">
        <table className="w-full text-left text-sm text-ink border-collapse">
          <caption className="sr-only">Frequently Asked Questions</caption>
          <thead className="border-b border-border bg-sand/40 text-xs uppercase font-semibold text-slate">
            <tr>
              <th scope="col" className="px-4 py-3 min-h-[44px]">Question</th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">Scope</th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">Order</th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">Status</th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">Revision</th>
              <th scope="col" className="px-4 py-3 min-h-[44px] text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate">
                  Loading FAQs...
                </td>
              </tr>
            )}

            {!loading && faqs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate">
                  <div className="flex flex-col items-center justify-center gap-3">
                    <p>{activeScope ? 'No FAQs in this scope' : 'No FAQs yet'}</p>
                    <Button variant="secondary" onClick={handleOpenCreate}>
                      New FAQ
                    </Button>
                  </div>
                </td>
              </tr>
            )}

            {!loading &&
              faqs.map((faq) => (
                <tr key={faq.id} className="hover:bg-cream/50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="line-clamp-2 max-w-md font-medium text-ink">
                      {faq.question}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-mono uppercase bg-sand text-slate font-medium">
                      {faq.scope}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate whitespace-nowrap">
                    {faq.order}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {faq.status === 'published' ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-semibold bg-success-bg text-success-text">
                        Published
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-semibold bg-sand text-slate">
                        Draft
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate whitespace-nowrap">
                    {faq.revision}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => handleOpenEdit(faq)}
                        aria-label={`Edit ${faq.question.slice(0, 30)}`}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() => handleDeletePrompt(faq)}
                        aria-label={`Delete ${faq.question.slice(0, 30)}`}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <FaqModal
        key={modalKey}
        isOpen={modalOpen}
        onClose={handleModalClose}
        onSuccess={handleModalSuccess}
        onReload={retry}
        faq={editingFaq}
        defaultScope={activeScope}
      />

      <ConfirmDialog
        isOpen={Boolean(faqToDelete)}
        title="Delete FAQ"
        description={`Are you sure you want to delete "${faqToDelete?.question ?? 'this FAQ'}"? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={deleteLoading}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setFaqToDelete(null)}
      />
    </div>
  );
}
