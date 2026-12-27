import React from 'react';
import { ConfirmDialog } from '../../components/common/index.js';
import type { ActionTarget } from './types.js';

export interface ServicesActionDialogProps {
  actionTarget: ActionTarget | null;
  actionLoading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ServicesActionDialog({
  actionTarget,
  actionLoading,
  onConfirm,
  onCancel,
}: ServicesActionDialogProps): React.JSX.Element | null {
  if (!actionTarget) return null;

  return (
    <ConfirmDialog
      isOpen={Boolean(actionTarget)}
      title={
        actionTarget.action === 'publish'
          ? 'Publish Service'
          : actionTarget.action === 'unpublish'
            ? 'Unpublish Service'
            : 'Delete Service'
      }
      description={
        actionTarget.action === 'publish'
          ? `Are you sure you want to publish "${actionTarget.service.title}"? It will become publicly visible.`
          : actionTarget.action === 'unpublish'
            ? `Are you sure you want to unpublish "${actionTarget.service.title}"? It will revert to draft mode and no longer be publicly accessible.`
            : `Are you sure you want to delete "${actionTarget.service.title}"? This action cannot be undone.`
      }
      confirmLabel={
        actionTarget.action === 'publish'
          ? 'Publish'
          : actionTarget.action === 'unpublish'
            ? 'Unpublish'
            : 'Delete'
      }
      cancelLabel="Cancel"
      variant={actionTarget.action === 'delete' ? 'danger' : 'primary'}
      isLoading={actionLoading}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
