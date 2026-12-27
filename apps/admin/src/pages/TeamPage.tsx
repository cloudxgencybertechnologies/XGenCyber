import React, { useState } from 'react';
import {
  listTeam,
  deleteTeamMember,
  ApiError,
  type TeamMember,
} from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Alert, Button, ConfirmDialog } from '../components/common/index.js';
import { TeamMemberModal } from './team/TeamMemberModal.js';
import { ErrorCodes } from '@site/shared';

export function TeamPage(): React.JSX.Element {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [modalKey, setModalKey] = useState(0);

  // Delete state
  const [memberToDelete, setMemberToDelete] = useState<TeamMember | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Accessible live announcements
  const [announcement, setAnnouncement] = useState('');

  const announce = (msg: string) => {
    setAnnouncement(msg);
  };

  const { data, loading, error, retry } = useApiQuery(
    (signal) => listTeam(signal),
    [],
  );

  const teamMembers = data?.data ?? [];

  const handleOpenCreate = () => {
    setEditingMember(null);
    setModalKey((k) => k + 1);
    setModalOpen(true);
  };

  const handleOpenEdit = (member: TeamMember) => {
    setEditingMember(member);
    setModalKey((k) => k + 1);
    setModalOpen(true);
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setEditingMember(null);
  };

  const handleModalSuccess = (member: TeamMember, isEdit: boolean) => {
    setModalOpen(false);
    setEditingMember(null);
    announce(`Team member ${member.name} ${isEdit ? 'updated' : 'created'}`);
    retry();
  };

  const handleDeletePrompt = (member: TeamMember) => {
    setDeleteError(null);
    setMemberToDelete(member);
  };

  const handleDeleteConfirm = async () => {
    if (!memberToDelete) return;

    setDeleteLoading(true);
    setDeleteError(null);
    try {
      await deleteTeamMember(memberToDelete.id, memberToDelete.revision);
      announce(`Team member ${memberToDelete.name} deleted`);
      setMemberToDelete(null);
      retry();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 404 || err.code === ErrorCodes.NOT_FOUND) {
          setDeleteError('This team member no longer exists');
          retry();
        } else if (err.status === 409 || err.code === ErrorCodes.CONFLICT) {
          setDeleteError('This team member was changed by someone else. Please reload and try again.');
          retry();
        } else if (err.status === 429) {
          const retrySec = err.retryAfterSeconds;
          setDeleteError(
            retrySec !== null && retrySec !== undefined
              ? `Too many requests. Try again in ${retrySec} seconds.`
              : 'Too many requests. Please wait a moment and try again.',
          );
        } else {
          setDeleteError(err.message || 'Failed to delete team member');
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
      {/* Live announcement region */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-serif text-ink">Team</h1>
          <p className="text-sm text-slate mt-1">
            Manage cybersecurity and AI team members displayed on the public site.
          </p>
        </div>
        <Button variant="primary" onClick={handleOpenCreate}>
          New team member
        </Button>
      </div>

      {/* Helper Note */}
      <p className="text-xs text-slate">
        Only Published members appear on the public Company page. Order is a number, lower shows first.
      </p>

      {/* Delete / Action Error */}
      {deleteError && (
        <Alert variant="danger">
          {deleteError}
        </Alert>
      )}

      {/* Query Error State */}
      {error && (
        <div className="space-y-4">
          <Alert variant="danger">
            {error.message || 'Failed to load team members'}
          </Alert>
          <div>
            <Button variant="secondary" onClick={retry}>
              Retry
            </Button>
          </div>
        </div>
      )}

      {/* Team Members Table */}
      <div className="overflow-x-auto w-full rounded-[var(--radius-card)] border border-border bg-white shadow-xs">
        <table className="w-full text-left text-sm text-ink border-collapse">
          <caption className="sr-only">Team Members</caption>
          <thead className="border-b border-border bg-sand/40 text-xs uppercase font-semibold text-slate">
            <tr>
              <th scope="col" className="px-4 py-3 min-h-[44px]">
                Initials
              </th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">
                Name
              </th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">
                Role Title
              </th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">
                Order
              </th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">
                Status
              </th>
              <th scope="col" className="px-4 py-3 min-h-[44px]">
                Revision
              </th>
              <th scope="col" className="px-4 py-3 min-h-[44px] text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate">
                  Loading team members...
                </td>
              </tr>
            )}

            {!loading && teamMembers.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-sm text-slate">
                  <div className="flex flex-col items-center justify-center gap-3">
                    <p>No team members yet</p>
                    <Button variant="secondary" onClick={handleOpenCreate}>
                      New team member
                    </Button>
                  </div>
                </td>
              </tr>
            )}

            {!loading &&
              teamMembers.map((member) => (
                <tr key={member.id} className="hover:bg-cream/50 transition-colors">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-sand text-ink text-xs font-bold font-mono">
                      {member.initials}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-ink whitespace-nowrap">
                    {member.name}
                  </td>
                  <td className="px-4 py-3 text-slate whitespace-nowrap">
                    {member.roleTitle}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate whitespace-nowrap">
                    {member.order}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {member.status === 'published' ? (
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
                    {member.revision}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => handleOpenEdit(member)}
                        aria-label={`Edit ${member.name}`}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() => handleDeletePrompt(member)}
                        aria-label={`Delete ${member.name}`}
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

      {/* Modal create/edit form */}
      <TeamMemberModal
        key={modalKey}
        isOpen={modalOpen}
        onClose={handleModalClose}
        onSuccess={handleModalSuccess}
        onReload={retry}
        member={editingMember}
      />

      {/* Delete confirmation dialog */}
      <ConfirmDialog
        isOpen={Boolean(memberToDelete)}
        title="Delete Team Member"
        description={`Are you sure you want to delete ${memberToDelete?.name ?? 'this team member'}? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={deleteLoading}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setMemberToDelete(null)}
      />
    </div>
  );
}
