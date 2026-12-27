import React from 'react';
import { Link } from 'react-router-dom';
import type { AdminServiceListItem } from '../../api/client.js';
import type { ActionTarget } from './types.js';
import { ServicesReorderButtons } from './ServicesReorderButtons.js';

export interface ServiceRowActionsProps {
  service: AdminServiceListItem;
  index: number;
  total: number;
  isReorderEnabled: boolean;
  reorderLoading: boolean;
  onMove: (index: number, direction: 'up' | 'down') => void;
  onSelectAction: (target: ActionTarget) => void;
}

export function ServiceRowActions({
  service,
  index,
  total,
  isReorderEnabled,
  reorderLoading,
  onMove,
  onSelectAction,
}: ServiceRowActionsProps): React.JSX.Element {
  return (
    <div className="flex items-center justify-end gap-1.5">
      {/* Reorder Up / Down Buttons */}
      <ServicesReorderButtons
        serviceTitle={service.title}
        index={index}
        total={total}
        isReorderEnabled={isReorderEnabled}
        reorderLoading={reorderLoading}
        onMove={onMove}
      />

      {/* Edit Link */}
      <Link
        to={`/services/${service.id}`}
        className="inline-flex items-center justify-center min-h-[44px] px-2.5 text-xs font-semibold text-blue hover:text-blue-hover focus-visible:outline-2 focus-visible:outline-blue"
      >
        Edit
      </Link>

      {/* Publish / Unpublish Button */}
      {service.status === 'draft' ? (
        <button
          type="button"
          onClick={() => onSelectAction({ service, action: 'publish' })}
          className="min-h-[44px] px-2.5 text-xs font-semibold text-success-text hover:underline transition-colors"
        >
          Publish
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onSelectAction({ service, action: 'unpublish' })}
          className="min-h-[44px] px-2.5 text-xs font-semibold text-warn-text hover:underline transition-colors"
        >
          Unpublish
        </button>
      )}

      {/* Delete Button (Draft only) */}
      {service.status === 'draft' && (
        <button
          type="button"
          onClick={() => onSelectAction({ service, action: 'delete' })}
          className="min-h-[44px] px-2.5 text-xs font-semibold text-danger-text hover:underline transition-colors"
        >
          Delete
        </button>
      )}
    </div>
  );
}
