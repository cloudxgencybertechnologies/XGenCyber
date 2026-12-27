import React from 'react';
import { Button, Alert } from '../../components/common/index.js';
import type { ValidationSummaryItem } from '../serviceFormUtils.js';

export interface ServiceFormHeaderProps {
  mode: 'create' | 'edit';
  title: string;
  currentServiceStatus?: string;
  revision: number;
  publicSiteUrl?: string;
  currentServiceSlug?: string;
  isSaving: boolean;
  isPublishing: boolean;
  statusMessage: string | null;
  loadError: string | null;
  publishErrors: string[];
  unmappedErrors: string[];
  errorSummary: ValidationSummaryItem[];
  onNavigateBack: () => void;
  onPublish: () => void;
  onUnpublish: () => void;
  onSave: () => void;
  onFocusField: (targetId: string) => void;
}

export function ServiceFormHeader({
  mode,
  title,
  currentServiceStatus,
  revision,
  publicSiteUrl,
  currentServiceSlug,
  isSaving,
  isPublishing,
  statusMessage,
  loadError,
  publishErrors,
  unmappedErrors,
  errorSummary,
  onNavigateBack,
  onPublish,
  onUnpublish,
  onSave,
  onFocusField,
}: ServiceFormHeaderProps): React.JSX.Element {
  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateBack}
              className="text-sm font-medium text-slate hover:text-ink min-h-[44px] flex items-center"
            >
              &larr; Services
            </button>
            <span className="text-slate">/</span>
            <h1 className="text-2xl font-bold text-ink">
              {mode === 'create' ? 'Create Service' : `Edit: ${title}`}
            </h1>
          </div>
          {mode === 'edit' && currentServiceStatus && (
            <div className="flex items-center gap-2 mt-1">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium uppercase tracking-wider ${
                  currentServiceStatus === 'published'
                    ? 'bg-success-bg text-success-text'
                    : 'bg-sand text-slate border border-border'
                }`}
              >
                {currentServiceStatus}
              </span>
              <span className="text-xs text-slate">Revision {revision}</span>
              {currentServiceStatus === 'published' && publicSiteUrl && currentServiceSlug && (
                <a
                  href={`${publicSiteUrl.replace(/\/$/, '')}/services/${currentServiceSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue hover:text-blue-hover underline ml-2 min-h-[44px] inline-flex items-center"
                >
                  View on public site &rarr;
                </a>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {mode === 'edit' && currentServiceStatus && (
            <Button
              type="button"
              variant="secondary"
              disabled={isPublishing || isSaving}
              onClick={currentServiceStatus === 'published' ? onUnpublish : onPublish}
              className="min-h-[44px] text-sm px-4"
            >
              {isPublishing
                ? currentServiceStatus === 'published' ? 'Unpublishing...' : 'Publishing...'
                : currentServiceStatus === 'published' ? 'Unpublish' : 'Publish'}
            </Button>
          )}
          <Button
            type="button"
            variant="primary"
            disabled={isSaving || isPublishing}
            onClick={onSave}
            className="min-h-[44px] text-sm px-5"
          >
            {isSaving ? 'Saving...' : mode === 'create' ? 'Create Service' : 'Save'}
          </Button>
        </div>
      </div>

      {statusMessage && <Alert variant="success"><strong className="block font-semibold mb-1">Success</strong>{statusMessage}</Alert>}
      {loadError && <Alert variant="danger"><strong className="block font-semibold mb-1">Error</strong>{loadError}</Alert>}
      {publishErrors.length > 0 && (
        <Alert variant="danger">
          <strong className="block font-semibold mb-1">Publishing Requirements Not Met</strong>
          <ul className="list-disc pl-5 space-y-1 text-sm">{publishErrors.map((err, idx) => <li key={idx}>{err}</li>)}</ul>
        </Alert>
      )}
      {unmappedErrors.length > 0 && (
        <Alert variant="danger">
          <strong className="block font-semibold mb-1">Validation Error</strong>
          <ul className="list-disc pl-5 space-y-1 text-sm">{unmappedErrors.map((err, idx) => <li key={idx}>{err}</li>)}</ul>
        </Alert>
      )}

      {errorSummary.length > 0 && (
        <div role="alert" aria-label="Validation summary" className="border border-danger-text/40 bg-danger-bg rounded-lg p-4 space-y-2">
          <h2 className="text-sm font-semibold text-danger-text">
            Please fix the following {errorSummary.length} error(s):
          </h2>
          <ul className="list-disc pl-5 space-y-1 text-sm">
            {errorSummary.map((item, idx) => (
              <li key={idx}>
                <button
                  type="button"
                  onClick={() => onFocusField(item.targetId)}
                  className="text-danger-text hover:underline text-left"
                >
                  {item.field}: {item.message}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
