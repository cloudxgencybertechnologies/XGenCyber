import React, { useState } from 'react';
import { listUsers, ApiError } from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { useAuth } from '../auth/AuthContext.js';
import { Alert, Button } from '../components/common/index.js';
import { UsersTable } from './users/UsersTable.js';
import { InviteUserModal } from './users/InviteUserModal.js';

export function UsersPage(): React.JSX.Element {
  const { user: currentUser } = useAuth();
  const [announcement, setAnnouncement] = useState('');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [lastInvitedEmail, setLastInvitedEmail] = useState<string | null>(null);
  const announce = (msg: string) => setAnnouncement(msg);

  const { data, loading, error, retry } = useApiQuery(
    (signal) => listUsers(signal),
    [],
  );

  const users = data?.users ?? [];

  let errorMessage: string | null = null;
  if (error) {
    if (error instanceof ApiError && error.status === 429) {
      const sec = error.retryAfterSeconds;
      errorMessage =
        sec !== null && sec !== undefined
          ? `Too many requests. Try again in ${sec} seconds.`
          : 'Too many requests. Try again later.';
    } else {
      errorMessage = error.message || 'Failed to load users.';
    }
  }

  return (
    <div className="space-y-6">
      {/* Live Region Announcement */}
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Users</h1>
          <p className="mt-1 text-sm text-slate">
            Administrative accounts, roles, and access management.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            setLastInvitedEmail(null);
            setInviteModalOpen(true);
          }}
        >
          Invite administrator
        </Button>
      </div>

      {/* Post-invite success notice */}
      {lastInvitedEmail && (
        <Alert variant="success">
          Invitation sent to {lastInvitedEmail}. The invitation email is being sent. The link expires in 24 hours.
        </Alert>
      )}

      {/* Error State */}
      {errorMessage && (
        <div className="space-y-4">
          <Alert variant="danger">{errorMessage}</Alert>
          <div>
            <Button variant="secondary" onClick={retry}>
              Retry
            </Button>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && !data && !errorMessage && (
        <div className="py-8 text-center text-sm text-slate">
          Loading users...
        </div>
      )}

      {/* Empty State */}
      {!loading && !errorMessage && users.length === 0 && (
        <div className="py-8 text-center text-sm text-slate">
          No users found.
        </div>
      )}

      {/* Users Table */}
      {!errorMessage && users.length > 0 && (
        <UsersTable
          users={users}
          currentUserId={currentUser?.id}
          onStatusUpdated={retry}
          announce={announce}
        />
      )}

      <InviteUserModal
        isOpen={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        onInvited={(email) => {
          setLastInvitedEmail(email);
          retry();
        }}
        announce={announce}
      />
    </div>
  );
}
