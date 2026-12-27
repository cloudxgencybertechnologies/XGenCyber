import React from 'react';
import { Alert, Button } from '../../components/common/index.js';

export interface ServicesAlertsProps {
  conflictOccurred: boolean;
  actionError: string | null;
  missingFields: string[];
  isGroupExceeding100: boolean;
  queryError: boolean;
  queryErrorMessage: string | null;
  onReloadConflict: () => void;
  onRetryQuery: () => void;
}

export function ServicesAlerts({
  conflictOccurred,
  actionError,
  missingFields,
  isGroupExceeding100,
  queryError,
  queryErrorMessage,
  onReloadConflict,
  onRetryQuery,
}: ServicesAlertsProps): React.JSX.Element {
  return (
    <>
      {/* Action / Conflict Alerts */}
      {conflictOccurred && (
        <div className="space-y-3">
          <Alert variant="danger">
            This service was changed by someone else. Reload to see the latest version.
          </Alert>
          <div>
            <Button variant="secondary" onClick={onReloadConflict}>
              Reload
            </Button>
          </div>
        </div>
      )}

      {actionError && !conflictOccurred && (
        <div className="space-y-3">
          <Alert variant="danger">{actionError}</Alert>
          {missingFields.length > 0 && (
            <div className="rounded-[var(--radius-card)] border border-border bg-sand/30 p-4">
              <h3 className="text-xs font-semibold uppercase text-ink">
                Required Fields to Publish:
              </h3>
              <ul className="mt-2 list-disc list-inside text-sm text-slate space-y-1">
                {missingFields.map((field) => (
                  <li key={field}>{field}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Warning when total exceeds 100 in group filter mode */}
      {isGroupExceeding100 && (
        <Alert variant="warn">
          Total services exceed 100. Displaying group results from first 100 services.
        </Alert>
      )}

      {/* Query Error State */}
      {queryError && (
        <div className="space-y-4">
          <Alert variant="danger">{queryErrorMessage}</Alert>
          <div>
            <Button variant="secondary" onClick={onRetryQuery}>
              Retry
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
