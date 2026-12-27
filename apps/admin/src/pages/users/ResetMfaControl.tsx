import React, { useState, useRef } from 'react';
import type { SafeUser } from '@site/shared';
import { ErrorCodes } from '@site/shared';
import { resetUserMfa, ApiError } from '../../api/client.js';
import {
  Button,
  Modal,
  PasswordField,
  Alert,
} from '../../components/common/index.js';
import { MfaTokenModal } from './MfaTokenModal.js';

export interface ResetMfaControlProps {
  user: SafeUser;
  isSelf: boolean;
  onUpdated: () => void;
  announce: (message: string) => void;
}

export function ResetMfaControl({
  user,
  isSelf,
  onUpdated,
  announce,
}: ResetMfaControlProps): React.JSX.Element {
  const [reauthOpen, setReauthOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordWarning, setPasswordWarning] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [reauthLimitExceeded, setReauthLimitExceeded] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [enrollmentToken, setEnrollmentToken] = useState<string | null>(null);

  const passwordInputRef = useRef<HTMLInputElement>(null);

  const handleCloseReauth = () => {
    if (isSubmitting) return;
    setReauthOpen(false);
    setCurrentPassword('');
    setPasswordError(null);
    setPasswordWarning(null);
    setGeneralError(null);
    setReauthLimitExceeded(false);
  };

  const handleCloseTokenModal = () => {
    setTokenModalOpen(false);
    setEnrollmentToken(null); // Ephemeral token cleared immediately
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!currentPassword) {
      setPasswordError('Please enter your current password');
      passwordInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    setPasswordError(null);
    setPasswordWarning(null);
    setGeneralError(null);

    try {
      const result = await resetUserMfa(user.id, { currentPassword });
      setReauthOpen(false);
      setPasswordError(null);
      setPasswordWarning(null);
      setGeneralError(null);
      setEnrollmentToken(result.enrollmentToken);
      setTokenModalOpen(true);
      announce(`MFA reset for ${user.name}`);
      onUpdated();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === ErrorCodes.INVALID_CURRENT_PASSWORD) {
          setPasswordError(err.message || 'Current password is incorrect');
          setPasswordWarning('Repeated wrong passwords will end your session');
          passwordInputRef.current?.focus();
        } else if (err.code === ErrorCodes.REAUTH_LIMIT_EXCEEDED) {
          setReauthLimitExceeded(true);
          setGeneralError('Too many incorrect password attempts. You have been signed out.');
        } else if (err.status === 404 || err.code === ErrorCodes.NOT_FOUND) {
          setGeneralError('This user no longer exists');
          onUpdated();
        } else if (err.status === 429) {
          const sec = err.retryAfterSeconds;
          setGeneralError(sec != null ? `Too many requests. Try again in ${sec} seconds.` : 'Too many requests. Try again later.');
        } else {
          setGeneralError(err.message || 'Failed to reset MFA');
        }
      } else if (err instanceof Error) {
        setGeneralError(err.message);
      } else {
        setGeneralError('Network error. Failed to reset MFA.');
      }
    } finally {
      setIsSubmitting(false);
      setCurrentPassword(''); // Cleared after EVERY attempt
    }
  };

  if (isSelf) {
    return (
      <span className="text-xs text-slate">
        Another administrator must reset your MFA
      </span>
    );
  }

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setGeneralError(null);
          setPasswordError(null);
          setPasswordWarning(null);
          setReauthOpen(true);
        }}
      >
        Reset MFA
      </Button>

      <Modal
        isOpen={reauthOpen}
        onClose={handleCloseReauth}
        title={`Reset MFA for ${user.name}`}
        description="This removes the user's authenticator and recovery codes, signs them out everywhere, and issues a one-time enrollment token."
        id="reset-mfa-reauth-modal"
      >
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="rounded-[var(--radius-card)] bg-sand/30 border border-border p-3 text-sm font-medium text-ink">
            {user.name} ({user.email})
          </div>

          {generalError && <Alert variant="danger">{generalError}</Alert>}

          <div className="space-y-1">
            <PasswordField
              ref={passwordInputRef}
              id={`reset-mfa-pw-${user.id}`}
              label="Current Password"
              required
              autoComplete="current-password"
              disabled={isSubmitting || reauthLimitExceeded}
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (passwordError) setPasswordError(null);
                if (passwordWarning) setPasswordWarning(null);
              }}
              error={passwordError ?? undefined}
              helperText="Confirm your password to reset this user's MFA"
            />
            {passwordWarning && (
              <p className="text-xs text-danger-text font-medium">
                {passwordWarning}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <Button
              type="button"
              variant="secondary"
              onClick={handleCloseReauth}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              isLoading={isSubmitting}
              disabled={reauthLimitExceeded}
            >
              Confirm and Reset MFA
            </Button>
          </div>
        </form>
      </Modal>

      <MfaTokenModal
        isOpen={tokenModalOpen}
        token={enrollmentToken ?? ''}
        targetName={user.name}
        onClose={handleCloseTokenModal}
      />
    </>
  );
}
