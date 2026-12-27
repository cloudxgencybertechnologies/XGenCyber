import React from 'react';
import { Alert } from '../../components/common/Alert.js';
import { Button } from '../../components/common/Button.js';

export interface SettingsEditorBannersProps {
  saveSuccess: boolean;
  isCorrupted: boolean;
  corruptedRawJson: string | null;
  conflictDetected: boolean;
  setConflictDetected: (val: boolean) => void;
  rateLimitSeconds: number | null;
  unmappedErrors: string[];
  errorSummary: Array<{ field: string; message: string; targetId: string }>;
  isDirty: boolean;
  setShowReloadConfirm: (val: boolean) => void;
  handleReloadLatest: () => Promise<void>;
}

export function SettingsEditorBanners({
  saveSuccess,
  isCorrupted,
  corruptedRawJson,
  conflictDetected,
  setConflictDetected,
  rateLimitSeconds,
  unmappedErrors,
  errorSummary,
  isDirty,
  setShowReloadConfirm,
  handleReloadLatest,
}: SettingsEditorBannersProps): React.JSX.Element {
  return (
    <>
      {/* Live Region for Save Announcements */}
      {saveSuccess ? (
        <div
          role="status"
          aria-live="polite"
          aria-label="Setting saved successfully"
          className="p-3 bg-success-bg text-success-text text-sm rounded-[var(--radius-btn)] border border-success-text/25 font-sans font-medium"
        >
          Setting saved successfully.
        </div>
      ) : null}

      {/* Corrupted Recovery Banner */}
      {isCorrupted ? (
        <div className="space-y-3">
          <Alert variant="danger">
            <strong>Setting stored in an invalid shape and must be repaired.</strong>
            <p className="mt-1 text-xs">
              The existing value stored on the server could not be validated with the current schema. You can inspect the stored raw payload below and enter valid data into the form to repair it. Saving will overwrite the corrupted value with the returned revision.
            </p>
          </Alert>
          {corruptedRawJson ? (
            <div className="space-y-1">
              <span className="text-xs font-semibold text-slate uppercase tracking-wide">
                Raw Stored Payload (Read-Only)
              </span>
              <pre
                data-testid="corrupted-raw-pre"
                className="overflow-x-auto p-3.5 bg-cream rounded-[var(--radius-card)] border border-border text-xs font-mono text-ink max-h-60 whitespace-pre-wrap break-all"
              >
                {corruptedRawJson}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* 409 Conflict Banner */}
      {conflictDetected ? (
        <Alert variant="warn">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <strong className="block font-semibold">
                This setting was changed by someone else.
              </strong>
              <span className="text-xs">
                Another administrator updated this setting since you loaded it. You can reload the latest version from the server or keep editing your local changes.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                onClick={() => {
                  if (isDirty) {
                    setShowReloadConfirm(true);
                  } else {
                    void handleReloadLatest();
                  }
                }}
              >
                Reload latest
              </Button>
              <Button
                variant="ghost"
                onClick={() => setConflictDetected(false)}
              >
                Keep editing
              </Button>
            </div>
          </div>
        </Alert>
      ) : null}

      {/* 429 Rate Limit Banner */}
      {rateLimitSeconds !== null ? (
        <Alert variant="danger">
          {rateLimitSeconds > 0
            ? `Too many requests. Try again in ${rateLimitSeconds} seconds.`
            : 'Too many requests. Try again later.'}
        </Alert>
      ) : null}

      {/* Unmapped and Server Errors */}
      {unmappedErrors.length > 0 ? (
        <Alert variant="danger">
          <ul className="list-disc pl-5 space-y-1">
            {unmappedErrors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </Alert>
      ) : null}

      {/* Client Validation Error Summary */}
      {errorSummary.length > 0 ? (
        <div
          role="region"
          aria-label="Validation error summary"
          className="p-4 bg-danger-bg/50 border border-danger-text/30 rounded-[var(--radius-card)] text-sm"
        >
          <h2 className="font-semibold text-danger-text text-sm mb-2">
            Please resolve the following errors:
          </h2>
          <ul className="space-y-1 list-disc pl-5 text-xs text-danger-text">
            {errorSummary.map((item, idx) => (
              <li key={idx}>
                <a
                  href={`#${item.targetId}`}
                  className="underline hover:text-ink font-medium"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(item.targetId)?.focus();
                  }}
                >
                  {item.field}: {item.message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
