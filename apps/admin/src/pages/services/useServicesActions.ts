import { useState } from 'react';
import {
  publishService,
  unpublishService,
  deleteService,
  reorderServices,
  parseValidationErrors,
  ApiError,
  type AdminServiceListItem,
} from '../../api/client.js';
import { ErrorCodes } from '@site/shared';
import type { ActionTarget } from './types.js';

export interface UseServicesActionsProps {
  services: AdminServiceListItem[];
  isReorderEnabled: boolean;
  onRefresh: () => void;
}

export function useServicesActions({
  services,
  isReorderEnabled,
  onRefresh,
}: UseServicesActionsProps) {
  const [actionTarget, setActionTarget] = useState<ActionTarget | null>(null);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [conflictOccurred, setConflictOccurred] = useState<boolean>(false);
  const [liveStatusMessage, setLiveStatusMessage] = useState<string>('');
  const [reorderLoading, setReorderLoading] = useState<boolean>(false);

  const handleActionConfirm = async () => {
    if (!actionTarget) return;
    const { service, action } = actionTarget;
    setActionLoading(true);
    setActionError(null);
    setMissingFields([]);
    setConflictOccurred(false);

    try {
      if (action === 'publish') {
        await publishService(service.id, service.revision);
        setLiveStatusMessage(`Service "${service.title}" successfully published.`);
      } else if (action === 'unpublish') {
        await unpublishService(service.id, service.revision);
        setLiveStatusMessage(`Service "${service.title}" unpublished and reverted to draft.`);
      } else if (action === 'delete') {
        await deleteService(service.id, service.revision);
        setLiveStatusMessage(`Service "${service.title}" deleted.`);
      }

      setActionTarget(null);
      onRefresh();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 409 || err.code === ErrorCodes.CONFLICT) {
          setConflictOccurred(true);
          setActionError('This service was changed by someone else. Reload to see the latest version.');
          setActionTarget(null);
          return;
        }

        if (err.status === 400 && action === 'publish' && err.details) {
          const fields = parseValidationErrors(err.details);
          setMissingFields(fields.length > 0 ? fields : ['Missing required publish fields']);
          setActionError(err.message || 'Service content is not ready for publishing');
          setActionTarget(null);
          return;
        }

        setActionError(err.message || 'Operation failed');
        setActionTarget(null);
      } else {
        setActionError('An unexpected error occurred.');
        setActionTarget(null);
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    if (!isReorderEnabled || reorderLoading) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= services.length) return;

    setReorderLoading(true);
    setActionError(null);

    const reordered = [...services];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(targetIndex, 0, moved);

    const payload = reordered.map((item, idx) => ({
      id: item.id,
      order: idx + 1,
      group: item.group,
    }));

    try {
      await reorderServices(payload);
      setLiveStatusMessage(`Reordered services in group.`);
      onRefresh();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setActionError(err.message || 'Reorder failed. Reloading latest list.');
      } else {
        setActionError('Reorder failed. Reloading latest list.');
      }
      onRefresh();
    } finally {
      setReorderLoading(false);
    }
  };

  const handleReloadConflict = () => {
    setConflictOccurred(false);
    setActionError(null);
    setActionTarget(null);
    onRefresh();
  };

  const handleCloseActionDialog = () => {
    if (!actionLoading) {
      setActionTarget(null);
      setActionError(null);
      setMissingFields([]);
    }
  };

  return {
    actionTarget,
    setActionTarget,
    actionLoading,
    actionError,
    missingFields,
    conflictOccurred,
    liveStatusMessage,
    reorderLoading,
    handleActionConfirm,
    handleMove,
    handleReloadConflict,
    handleCloseActionDialog,
  };
}
