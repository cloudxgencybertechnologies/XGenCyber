import React, { useState } from 'react';
import type { SafeUser } from '@site/shared';
import { updateUserStatus, ApiError } from '../../api/client.js';
import { Button, ConfirmDialog, Alert } from '../../components/common/index.js';

export interface UserStatusControlProps {
  user: SafeUser;
  isSelf: boolean;
  isLastActiveAdmin: boolean;
  onStatusUpdated: () => void;
  announce: (message: string) => void;
}

export function UserStatusControl({
  user,
  isSelf,
  isLastActiveAdmin,
  onStatusUpdated,
  announce,
}: UserStatusControlProps): React.JSX.Element {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    setIsSubmitting(true);
    setErrorMsg(null);
    const nextActive = !user.isActive;

    try {
      await updateUserStatus(user.id, { isActive: nextActive });
      setConfirmOpen(false);
      onStatusUpdated();
      announce(`${user.name} ${nextActive ? 'reactivated' : 'deactivated'}`);
    } catch (err: unknown) {
      setConfirmOpen(false);
      if (err instanceof ApiError) {
        if (err.status === 404) {
          setErrorMsg('This user no longer exists');
          onStatusUpdated();
        } else if (err.status === 400 || err.status === 409) {
          setErrorMsg(
            err.message ||
              (nextActive ? 'Failed to reactivate user' : 'Failed to deactivate user'),
          );
        } else if (err.status === 429) {
          const sec = err.retryAfterSeconds;
          setErrorMsg(
            sec !== null && sec !== undefined
              ? `Too many requests. Try again in ${sec} seconds.`
              : 'Too many requests. Try again later.',
          );
        } else {
          setErrorMsg(err.message || 'Failed to update user status.');
        }
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Network error. Failed to update user status.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const dialogTitle = user.isActive
    ? `Deactivate ${user.name}`
    : `Reactivate ${user.name}`;

  const dialogDescription = user.isActive
    ? `Are you sure you want to deactivate ${user.name} (${user.email})? They are signed out everywhere immediately.`
    : `Are you sure you want to reactivate ${user.name} (${user.email})? They can sign in again with their existing credentials.`;

  return (
    <div className="flex flex-col items-end gap-1">
      {errorMsg && (
        <div className="w-full max-w-xs text-left mb-1">
          <Alert variant="danger">{errorMsg}</Alert>
        </div>
      )}

      {user.isActive ? (
        isSelf ? (
          <span className="text-xs text-slate">
            You cannot deactivate your own account
          </span>
        ) : isLastActiveAdmin ? (
          <div className="inline-flex items-center gap-2">
            <Button
              variant="danger"
              disabled
              aria-label="Cannot deactivate last active administrator"
            >
              Deactivate
            </Button>
            <span className="text-xs text-slate">
              Last active administrator
            </span>
          </div>
        ) : (
          <Button
            variant="danger"
            onClick={() => {
              setErrorMsg(null);
              setConfirmOpen(true);
            }}
          >
            Deactivate
          </Button>
        )
      ) : (
        <Button
          variant="secondary"
          onClick={() => {
            setErrorMsg(null);
            setConfirmOpen(true);
          }}
        >
          Reactivate
        </Button>
      )}

      <ConfirmDialog
        isOpen={confirmOpen}
        title={dialogTitle}
        description={dialogDescription}
        confirmLabel={user.isActive ? 'Deactivate' : 'Reactivate'}
        cancelLabel="Cancel"
        variant={user.isActive ? 'danger' : 'primary'}
        isLoading={isSubmitting}
        onConfirm={handleConfirm}
        onCancel={() => {
          if (!isSubmitting) setConfirmOpen(false);
        }}
      />
    </div>
  );
}
