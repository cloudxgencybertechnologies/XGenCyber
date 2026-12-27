import React from 'react';
import type { Faq, FaqScope } from '@site/shared';
import {
  Modal,
  Button,
  Alert,
  TextField,
  Textarea,
  Select,
  ConfirmDialog,
} from '../../components/common/index.js';
import { useFaqForm } from './useFaqForm.js';

export interface FaqModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (faq: Faq, isEdit: boolean) => void;
  onReload?: () => void;
  faq: Faq | null;
  defaultScope?: FaqScope;
}

export function FaqModal({
  isOpen,
  onClose,
  onSuccess,
  onReload,
  faq,
  defaultScope,
}: FaqModalProps): React.JSX.Element | null {
  const form = useFaqForm({
    faq,
    defaultScope,
    onSuccess,
    onClose,
    onReload,
  });

  if (!isOpen) return null;

  const title = form.isEdit ? 'Edit FAQ' : 'New FAQ';

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={form.requestClose}
        title={title}
        className="w-full max-w-2xl"
      >
        <form onSubmit={form.handleSubmit} className="space-y-5 p-1" noValidate>
          {/* Client-side Error Summary with Anchor Links */}
          {form.errorSummary.length > 0 && (
            <div
              id="faq-modal-errors"
              role="alert"
              tabIndex={-1}
              className="p-3.5 bg-danger-bg/50 border border-danger-text/20 rounded-[var(--radius-card)] focus:outline-none focus-visible:outline-2 focus-visible:outline-danger-text"
            >
              <p className="text-sm font-semibold text-danger-text">
                Please fix the following errors:
              </p>
              <ul className="mt-1.5 list-disc list-inside space-y-0.5 text-xs text-danger-text">
                {form.errorSummary.map((err, idx) => (
                  <li key={idx}>
                    <a
                      href={`#${err.targetId}`}
                      onClick={(e) => {
                        e.preventDefault();
                        document.getElementById(err.targetId)?.focus();
                      }}
                      className="underline hover:text-ink font-medium"
                    >
                      {err.message}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Conflict 409 State */}
          {form.conflictDetected && (
            <Alert variant="danger">
              <div className="space-y-2">
                <p className="font-semibold">
                  This FAQ was changed by someone else.
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={form.requestReloadLatest}
                  >
                    Reload latest
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => form.setConflictDetected(false)}
                  >
                    Keep editing
                  </Button>
                </div>
              </div>
            </Alert>
          )}

          {/* 404 Not Found State */}
          {form.notFound && (
            <Alert variant="danger">
              <div className="space-y-2">
                <p className="font-semibold">This FAQ no longer exists</p>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={form.requestClose}
                >
                  Close
                </Button>
              </div>
            </Alert>
          )}

          {/* Rate Limit 429 */}
          {form.rateLimitSeconds !== null && form.rateLimitSeconds > 0 && (
            <Alert variant="danger">
              Too many requests. Try again in {form.rateLimitSeconds} seconds.
            </Alert>
          )}

          {/* Generic Error */}
          {form.genericError && (
            <Alert variant="danger">
              {form.genericError}
            </Alert>
          )}

          {/* Question (TextField, max 160) */}
          <TextField
            id="faq-question"
            label="Question"
            required
            maxLength={160}
            value={form.question}
            onChange={(e) => form.setQuestion(e.target.value)}
            error={form.fieldErrors.question}
            helperText="Question text (up to 160 characters)."
          />

          {/* Answer (Textarea, max 800) */}
          <Textarea
            id="faq-answer"
            label="Answer"
            required
            rows={5}
            maxLength={800}
            showCount
            value={form.answer}
            onChange={(e) => form.setAnswer(e.target.value)}
            error={form.fieldErrors.answer}
            helperText="Detailed answer (up to 800 characters)."
          />

          {/* Scope and Order Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              id="faq-scope"
              label="Scope"
              value={form.scope}
              onChange={(e) => form.setScope(e.target.value as FaqScope)}
              error={form.fieldErrors.scope}
              helperText="Section where this question appears."
              options={[
                { value: 'home', label: 'Home' },
                { value: 'company', label: 'Company' },
                { value: 'contact', label: 'Contact' },
              ]}
            />

            <TextField
              id="faq-order"
              label="Display Order"
              type="number"
              value={form.order}
              onChange={(e) => form.setOrder(parseInt(e.target.value, 10) || 0)}
              error={form.fieldErrors.order}
              helperText="Display priority (lower numbers appear first)."
            />
          </div>

          {/* Status (Select Draft/Published) */}
          <Select
            id="faq-status"
            label="Status"
            value={form.status}
            onChange={(e) => form.setStatus(e.target.value as 'draft' | 'published')}
            error={form.fieldErrors.status}
            helperText="Only published FAQs are shown publicly."
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'published', label: 'Published' },
            ]}
          />

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              onClick={form.requestClose}
              disabled={form.isSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={form.isSaving}
            >
              {form.isSaving
                ? 'Saving...'
                : form.isEdit
                  ? 'Save changes'
                  : 'Create FAQ'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Discard Confirmation Dialog */}
      <ConfirmDialog
        isOpen={form.showDiscardConfirm}
        title="Discard unsaved changes?"
        description="You have unsaved changes. Are you sure you want to close without saving?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="danger"
        onConfirm={form.confirmDiscard}
        onCancel={form.cancelDiscard}
      />

      {/* Reload Latest Confirmation Dialog */}
      <ConfirmDialog
        isOpen={form.showReloadConfirm}
        title="Discard changes and reload latest?"
        description="You have unsaved changes. Discard them and reload latest?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="danger"
        onConfirm={form.confirmReloadLatest}
        onCancel={form.cancelReloadLatest}
      />
    </>
  );
}
