import React, { useState, useRef } from 'react';
import { InviteUserRequestSchema, ErrorCodes, type InviteUserRequest } from '@site/shared';
import { inviteUser, ApiError } from '../../api/client.js';
import {
  Modal,
  TextField,
  PasswordField,
  Button,
  Alert,
  ConfirmDialog,
} from '../../components/common/index.js';

export interface InviteUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInvited: (email: string) => void;
  announce?: (message: string) => void;
}

export function InviteUserModal({
  isOpen,
  onClose,
  onInvited,
  announce,
}: InviteUserModalProps): React.JSX.Element {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');

  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    currentPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [passwordWarning, setPasswordWarning] = useState<string | null>(null);
  const [reauthLimitExceeded, setReauthLimitExceeded] = useState(false);
  const [summaryErrors, setSummaryErrors] = useState<Array<{ field: string; message: string }>>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const isDirty = Boolean(name.trim() || email.trim() || currentPassword);

  const clearForm = () => {
    setName('');
    setEmail('');
    setCurrentPassword('');
    setFieldErrors({});
    setFormError(null);
    setPasswordWarning(null);
    setSummaryErrors([]);
    setReauthLimitExceeded(false);
  };

  const handleRequestClose = () => {
    if (isSubmitting) return;
    if (reauthLimitExceeded || !isDirty) {
      clearForm();
      onClose();
    } else {
      setConfirmCloseOpen(true);
    }
  };

  const handleConfirmDiscard = () => {
    setConfirmCloseOpen(false);
    clearForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    setPasswordWarning(null);
    setFieldErrors({});
    setSummaryErrors([]);

    const payload: InviteUserRequest = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role: 'admin',
      currentPassword,
    };

    const result = InviteUserRequestSchema.safeParse(payload);
    if (!result.success) {
      const formatted = result.error.format();
      const errs: { name?: string; email?: string; currentPassword?: string } = {};
      const summaryList: Array<{ field: string; message: string }> = [];

      if (formatted.name?._errors?.[0]) {
        errs.name = formatted.name._errors[0];
        summaryList.push({ field: 'name', message: errs.name });
      }
      if (formatted.email?._errors?.[0]) {
        errs.email = formatted.email._errors[0];
        summaryList.push({ field: 'email', message: errs.email });
      }
      if (formatted.currentPassword?._errors?.[0]) {
        errs.currentPassword = formatted.currentPassword._errors[0];
        summaryList.push({ field: 'currentPassword', message: errs.currentPassword });
      }

      setFieldErrors(errs);
      setSummaryErrors(summaryList);
      if (errs.name) nameInputRef.current?.focus();
      else if (errs.email) emailInputRef.current?.focus();
      else if (errs.currentPassword) passwordInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await inviteUser(payload);
      const invitedEmail = payload.email;
      clearForm();
      onClose();
      onInvited(invitedEmail);
      if (announce) announce(`Invitation sent to ${invitedEmail}`);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 409 || err.code === ErrorCodes.CONFLICT) {
          setFieldErrors((prev) => ({ ...prev, email: err.message || 'A user with this email already exists' }));
          emailInputRef.current?.focus();
        } else if (err.code === ErrorCodes.INVALID_CURRENT_PASSWORD) {
          setFieldErrors((prev) => ({ ...prev, currentPassword: err.message || 'Current password is incorrect' }));
          setPasswordWarning('Repeated wrong passwords will end your session');
          passwordInputRef.current?.focus();
        } else if (err.code === ErrorCodes.REAUTH_LIMIT_EXCEEDED) {
          clearForm();
          setReauthLimitExceeded(true);
          setFormError('Too many incorrect password attempts. You have been signed out.');
        } else if (err.status === 429) {
          const sec = err.retryAfterSeconds;
          setFormError(sec != null ? `Too many requests. Try again in ${sec} seconds.` : 'Too many requests. Try again later.');
        } else if (err.code === ErrorCodes.VALIDATION_ERROR && err.details) {
          const details = err.details as Record<string, { _errors?: string[] }>;
          const errs: { name?: string; email?: string; currentPassword?: string } = {
            name: details.name?._errors?.[0],
            email: details.email?._errors?.[0],
            currentPassword: details.currentPassword?._errors?.[0],
          };
          const summaryList: Array<{ field: string; message: string }> = [];
          if (errs.name) summaryList.push({ field: 'name', message: errs.name });
          if (errs.email) summaryList.push({ field: 'email', message: errs.email });
          if (errs.currentPassword) summaryList.push({ field: 'currentPassword', message: errs.currentPassword });
          setFieldErrors(errs);
          setSummaryErrors(summaryList);
          setFormError(err.message || 'Validation error');
          setTimeout(() => {
            if (errs.name) nameInputRef.current?.focus();
            else if (errs.email) emailInputRef.current?.focus();
            else if (errs.currentPassword) passwordInputRef.current?.focus();
          }, 0);
        } else {
          setFormError(err.message || 'Failed to send invitation');
        }
      } else if (err instanceof Error) {
        setFormError(err.message);
      } else {
        setFormError('Network error. Failed to send invitation.');
      }
    } finally {
      setIsSubmitting(false);
      setCurrentPassword(''); // Cleared after EVERY attempt
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleRequestClose}
        title="Invite administrator"
        description="Send an email invitation to add a new administrator account."
        id="invite-user-modal"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {formError && <Alert variant="danger">{formError}</Alert>}

          {summaryErrors.length > 0 && (
            <Alert variant="danger">
              <p className="font-semibold mb-1">Please correct the errors before submitting</p>
              <ul className="list-disc list-inside space-y-1 text-xs">
                {summaryErrors.map((err, idx) => (
                  <li key={idx}>{err.message}</li>
                ))}
              </ul>
            </Alert>
          )}

          <TextField
            ref={nameInputRef}
            id="invite-user-name"
            label="Name"
            required
            disabled={isSubmitting || reauthLimitExceeded}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
            }}
            error={fieldErrors.name}
            helperText="1–80 characters, letters, spaces and standard punctuation."
          />

          <TextField
            ref={emailInputRef}
            id="invite-user-email"
            label="Email"
            type="email"
            required
            disabled={isSubmitting || reauthLimitExceeded}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }}
            error={fieldErrors.email}
          />

          <div className="flex flex-col gap-1.5 w-full">
            <span className="text-sm font-medium font-sans text-ink">Role</span>
            <div className="flex items-center px-3.5 py-2 min-h-[44px] bg-sand/30 border border-border rounded-[var(--radius-btn)] text-sm font-sans text-ink">
              <span className="font-medium">Administrator</span>
              <span className="ml-2 text-xs text-slate font-normal">(full administrative access)</span>
            </div>
          </div>

          <div className="space-y-1">
            <PasswordField
              ref={passwordInputRef}
              id="invite-user-current-password"
              label="Current Password"
              required
              autoComplete="current-password"
              disabled={isSubmitting || reauthLimitExceeded}
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (fieldErrors.currentPassword) setFieldErrors((prev) => ({ ...prev, currentPassword: undefined }));
                if (passwordWarning) setPasswordWarning(null);
              }}
              error={fieldErrors.currentPassword}
              helperText="Confirm your password to send an invitation"
            />
            {passwordWarning && <p className="text-xs text-danger-text font-medium">{passwordWarning}</p>}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Button type="button" variant="secondary" onClick={handleRequestClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting} disabled={reauthLimitExceeded}>
              Send invitation
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={confirmCloseOpen}
        title="Discard unsaved invitation?"
        description="You have unsaved changes. Discarding will clear the form."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="danger"
        onConfirm={handleConfirmDiscard}
        onCancel={() => setConfirmCloseOpen(false)}
      />
    </>
  );
}
