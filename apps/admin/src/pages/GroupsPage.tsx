import React, { useState, useMemo } from 'react';
import {
  listGroups,
  deleteGroup,
  ApiError,
  type ServiceGroup,
} from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Alert, Button, ConfirmDialog } from '../components/common/index.js';
import { CategoryGroupsSection } from './groups/CategoryGroupsSection.js';
import { CreateGroupModal } from './groups/CreateGroupModal.js';
import { EditGroupModal } from './groups/EditGroupModal.js';

export function GroupsPage(): React.JSX.Element {
  const { data: groupsData, loading, error, errorMessage, retry } = useApiQuery(
    (signal) => listGroups(signal),
    [],
  );

  const groups = useMemo(() => groupsData?.data || [], [groupsData]);

  // Group by category
  const securityGroups = useMemo(
    () => groups.filter((g) => g.category === 'security').sort((a, b) => a.order - b.order),
    [groups],
  );

  const aiGroups = useMemo(
    () => groups.filter((g) => g.category === 'ai').sort((a, b) => a.order - b.order),
    [groups],
  );

  // Live status announcements
  const [liveStatusMessage, setLiveStatusMessage] = useState<string>('');

  // Page level error
  const [pageError, setPageError] = useState<string | null>(null);

  // Modal States
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [editGroup, setEditGroup] = useState<ServiceGroup | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ServiceGroup | null>(null);
  const [deleteLoading, setDeleteLoading] = useState<boolean>(false);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;

    setDeleteLoading(true);
    setPageError(null);

    try {
      await deleteGroup(deleteTarget.id, deleteTarget.revision);
      setLiveStatusMessage(`Service group "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      retry();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setPageError(err.message || 'Cannot delete service group.');
      } else {
        setPageError('An unexpected error occurred while deleting service group.');
      }
      setDeleteTarget(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Region for Screen Readers */}
      <div aria-live="polite" className="sr-only">
        {liveStatusMessage}
      </div>

      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Service Groups</h1>
          <p className="mt-1 text-sm text-slate">
            Organize services into public categories and ordered groups.
          </p>
        </div>
        <div>
          <Button variant="primary" onClick={() => setIsCreateOpen(true)}>
            New group
          </Button>
        </div>
      </div>

      {/* Page Level Error */}
      {pageError && (
        <Alert variant="danger">
          {pageError}
        </Alert>
      )}

      {/* Query Error */}
      {error && (
        <div className="space-y-4">
          <Alert variant="danger">{errorMessage}</Alert>
          <div>
            <Button variant="secondary" onClick={retry}>
              Retry
            </Button>
          </div>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="p-8 text-center text-sm text-slate">
          Loading service groups...
        </div>
      )}

      {/* Content: Grouped by Category */}
      {!loading && (
        <div className="space-y-8">
          <CategoryGroupsSection
            title="Security Services"
            groups={securityGroups}
            emptyMessage="No service groups created for Security Services."
            caption="Security Service Groups"
            onEdit={(group) => setEditGroup(group)}
            onDelete={(group) => setDeleteTarget(group)}
          />

          <CategoryGroupsSection
            title="AI Solutions"
            groups={aiGroups}
            emptyMessage="No service groups created for AI Solutions."
            caption="AI Solutions Groups"
            onEdit={(group) => setEditGroup(group)}
            onDelete={(group) => setDeleteTarget(group)}
          />
        </div>
      )}

      {/* Create Group Modal */}
      <CreateGroupModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        initialOrder={groups.length}
        onSuccess={(name) => {
          setLiveStatusMessage(`Service group "${name}" created successfully.`);
          retry();
        }}
      />

      {/* Edit Group Modal */}
      <EditGroupModal
        group={editGroup}
        onClose={() => setEditGroup(null)}
        onSuccess={(name) => {
          setLiveStatusMessage(`Service group "${name}" updated successfully.`);
          retry();
        }}
        onReload={retry}
      />

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <ConfirmDialog
          isOpen={Boolean(deleteTarget)}
          title="Delete Service Group"
          description={`Are you sure you want to delete "${deleteTarget.name}"? Groups referenced by existing services cannot be deleted.`}
          confirmLabel="Delete"
          cancelLabel="Cancel"
          variant="danger"
          isLoading={deleteLoading}
          onConfirm={handleDeleteConfirm}
          onCancel={() => !deleteLoading && setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
