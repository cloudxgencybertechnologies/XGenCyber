import React, { useState } from 'react';
import { ErrorCodes } from '@site/shared';
import { useAuth } from '../../auth/AuthContext.js';
import { changePassword, getMe, ApiError } from '../../api/client.js';
import { Button, PasswordField, Alert } from '../../components/common/index.js';

export function ChangePasswordCard(): React.JSX.Element {
  const { setAuthenticatedUser } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const passwordLengthValid = newPassword.length >= 12;
  const passwordMaxValid = newPassword.length > 0 && newPassword.length <= 128;

  const passwordHints = [
    {
      label: 'At least 12 characters',
      valid: passwordLengthValid,
    },
    {
      label: 'At most 128 characters',
      valid: passwordMaxValid,
    },
    {
      label: 'Not a common password (server-verified)',
      valid: false,
    },
    {
      label: 'Must not contain parts of your name or email (server-verified)',
      valid: false,
    },
  ];

  const handlePasswordSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (!newPassword) {
      setPasswordError('Please enter a new password.');
      return;
    }
    if (newPassword.length < 12) {
      setPasswordError('New password must be at least 12 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setPasswordLoading(true);
    try {
      await changePassword({
        currentPassword,
        newPassword,
      });

      // Re-fetch /me to refresh profile data with new session
      const updatedUser = await getMe();
      setAuthenticatedUser(updatedUser);

      setPasswordSuccess('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === ErrorCodes.INVALID_CURRENT_PASSWORD) {
          setPasswordError('Current password is incorrect.');
        } else if (err.code === ErrorCodes.REAUTH_LIMIT_EXCEEDED) {
          setPasswordError(
            'Session ended due to repeated failed password attempts. Please sign in again.',
          );
        } else if (err.code === ErrorCodes.INVALID_PASSWORD) {
          setPasswordError(err.message || 'New password does not meet requirements.');
        } else if (err.code === ErrorCodes.RATE_LIMITED || err.status === 429) {
          const waitTime = err.retryAfterSeconds
            ? ` in ${err.retryAfterSeconds} seconds`
            : ' later';
          setPasswordError(`Too many requests. Please try again${waitTime}.`);
        } else {
          setPasswordError(err.message || 'Failed to update password.');
        }
      } else {
        setPasswordError('Network error. Unable to update password.');
      }
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-[var(--radius-card)] border border-border p-6 shadow-sm space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-ink">Change Password</h2>
        <p className="text-sm text-slate mt-1">
          Update your password. Repeated wrong current passwords will end your session for security.
        </p>
      </div>

      {passwordSuccess ? <Alert variant="success">{passwordSuccess}</Alert> : null}
      {passwordError ? <Alert variant="danger">{passwordError}</Alert> : null}

      <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4 max-w-lg">
        <PasswordField
          id="profile-current-password"
          label="Current Password"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          disabled={passwordLoading}
          helperText="Note: Repeated incorrect current passwords will terminate your active session."
        />

        <PasswordField
          id="profile-new-password"
          label="New Password"
          required
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          disabled={passwordLoading}
          hints={passwordHints}
        />

        <PasswordField
          id="profile-confirm-password"
          label="Confirm New Password"
          required
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          disabled={passwordLoading}
        />

        <div className="pt-2">
          <Button
            type="submit"
            variant="primary"
            isLoading={passwordLoading}
          >
            Update Password
          </Button>
        </div>
      </form>
    </div>
  );
}
