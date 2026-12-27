import React from 'react';
import type { TeamMember } from '@site/shared';
import {
  Modal,
  TextField,
  Textarea,
  Select,
  RepeatableList,
  Button,
  Alert,
  ConfirmDialog,
} from '../../components/common/index.js';
import {
  useTeamMemberForm,
  generateClientId,
  type CredentialItem,
} from './useTeamMemberForm.js';

export interface TeamMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (member: TeamMember, isEdit: boolean) => void;
  onReload?: () => void;
  member: TeamMember | null;
}

export function TeamMemberModal({
  isOpen,
  onClose,
  onSuccess,
  onReload,
  member,
}: TeamMemberModalProps): React.JSX.Element | null {
  const form = useTeamMemberForm({
    member,
    onSuccess,
    onClose,
    onReload,
  });

  if (!isOpen) return null;

  const title = form.isEdit ? 'Edit Team Member' : 'New Team Member';

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={form.requestClose}
        title={title}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto"
      >
        <form onSubmit={form.handleSubmit} noValidate className="space-y-5 p-1">
          {/* Error Summary */}
          {form.errorSummary.length > 0 && (
            <div
              id="team-modal-errors"
              role="alert"
              aria-label="Validation Errors"
              className="p-4 rounded-[var(--radius-card)] bg-danger-bg border border-danger-text/20"
            >
              <h3 className="text-sm font-semibold text-danger-text">
                Please fix the following errors:
              </h3>
              <ul className="mt-2 list-disc list-inside space-y-1 text-xs text-danger-text">
                {form.errorSummary.map((err, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => document.getElementById(err.targetId)?.focus()}
                      className="underline hover:opacity-80 text-left font-medium"
                    >
                      {err.field}: {err.message}
                    </button>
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
                  This team member was changed by someone else.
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
                <p className="font-semibold">This team member no longer exists.</p>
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
            <Alert variant="danger">{form.genericError}</Alert>
          )}

          {/* Name Field */}
          <TextField
            id="team-name"
            label="Name"
            required
            maxLength={80}
            value={form.name}
            onChange={(e) => form.setName(e.target.value)}
            error={form.fieldErrors['name']}
            helperText="Full name of team member (2 to 80 characters)."
          />

          {/* Role Title Field */}
          <TextField
            id="team-role-title"
            label="Role Title"
            required
            maxLength={80}
            value={form.roleTitle}
            onChange={(e) => form.setRoleTitle(e.target.value)}
            error={form.fieldErrors['roleTitle']}
            helperText="Job title or specialization (1 to 80 characters)."
          />

          {/* Bio Field */}
          <Textarea
            id="team-bio"
            label="Bio"
            required
            maxLength={400}
            showCount
            rows={4}
            value={form.bio}
            onChange={(e) => form.setBio(e.target.value)}
            error={form.fieldErrors['bio']}
            helperText="Professional background and expertise (up to 400 characters)."
          />

          {/* Credentials RepeatableList */}
          <RepeatableList<CredentialItem>
            title="Credentials"
            itemLabel="credential"
            description="Certifications and qualifications (up to 6 items, max 60 characters each)."
            items={form.credentials}
            onItemsChange={form.setCredentials}
            createDefaultItem={() => ({
              _clientId: generateClientId(),
              text: '',
            })}
            getItemId={(item) => item._clientId}
            maxItems={6}
            errorMessage={form.fieldErrors['credentials']}
            renderItem={(item, index, onUpdate) => (
              <div>
                <input
                  id={`field-credential-${index}`}
                  type="text"
                  maxLength={60}
                  value={item.text}
                  onChange={(e) => onUpdate({ ...item, text: e.target.value })}
                  placeholder="e.g. CISSP, OSCP, CISM"
                  aria-label={`Credential ${index + 1}`}
                  className={`w-full bg-white border rounded-[var(--radius-btn)] px-3 py-2 text-sm text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                    form.fieldErrors[`credentials.${index}`]
                      ? 'border-danger-text'
                      : 'border-border'
                  }`}
                />
                {form.fieldErrors[`credentials.${index}`] && (
                  <p className="text-xs text-danger-text mt-1" role="alert">
                    {form.fieldErrors[`credentials.${index}`]}
                  </p>
                )}
              </div>
            )}
          />

          {/* Order Field */}
          <TextField
            id="team-order"
            label="Display Order"
            type="number"
            value={form.order}
            onChange={(e) => form.setOrder(parseInt(e.target.value, 10) || 0)}
            error={form.fieldErrors['order']}
            helperText="Lower numbers appear first on the public Company page."
          />

          {/* Status Select */}
          <Select
            id="team-status"
            label="Status"
            value={form.status}
            onChange={(e) =>
              form.setStatus(e.target.value as 'draft' | 'published')
            }
            error={form.fieldErrors['status']}
            helperText="Draft members are hidden from the public site."
            options={[
              { value: 'draft', label: 'Draft' },
              { value: 'published', label: 'Published' },
            ]}
          />

          {/* Form Actions */}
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
                  : 'Create member'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Discard Confirmation Dialog */}
      <ConfirmDialog
        isOpen={form.showDiscardConfirm}
        title="Discard unsaved changes?"
        description="You have unsaved changes. Are you sure you want to close without saving?"
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        variant="danger"
        onConfirm={form.confirmDiscard}
        onCancel={form.cancelDiscard}
      />

      {/* Reload Latest Confirmation Dialog */}
      <ConfirmDialog
        isOpen={form.showReloadConfirm}
        title="Discard changes and reload latest?"
        description="You have unsaved changes. Discard them and reload the latest team member?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="danger"
        onConfirm={form.confirmReloadLatest}
        onCancel={form.cancelReloadLatest}
      />
    </>
  );
}
