import React, { useState } from 'react';
import {
  updateLeadStatus,
  getLead,
  ApiError,
  type AdminLeadDetail,
  type LeadStatus,
} from '../../api/client.js';
import { ErrorCodes } from '@site/shared';
import { Alert, Button, Select, ConfirmDialog } from '../../components/common/index.js';
import { VALID_STATUSES } from './LeadFilters.js';

interface LeadStatusControlProps {
  leadId: string;
  currentStatus: LeadStatus;
  revision: number;
  onStatusUpdated: (lead: AdminLeadDetail) => void;
  announce: (msg: string) => void;
}

export function LeadStatusControl({
  leadId,
  currentStatus,
  revision,
  onStatusUpdated,
  announce,
}: LeadStatusControlProps): React.JSX.Element {
  const [selectedStatus, setSelectedStatus] = useState<LeadStatus>(currentStatus);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [is404, setIs404] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [showConfirmReload, setShowConfirmReload] = useState(false);

  const isDirty = selectedStatus !== currentStatus;

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedStatus(e.target.value as LeadStatus);
    setErrorMsg(null);
    setConflict(false);
  };

  const handleSave = async () => {
    if (!isDirty || saving) return;
    setSaving(true);
    setErrorMsg(null);
    setConflict(false);

    try {
      const result = await updateLeadStatus(leadId, revision, {
        status: selectedStatus,
      });
      onStatusUpdated(result.data);
      announce(`Lead status updated to ${result.data.status}`);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 409 || err.code === ErrorCodes.CONFLICT) {
          setConflict(true);
        } else if (err.status === 404 || err.code === ErrorCodes.NOT_FOUND) {
          setIs404(true);
          setErrorMsg('This lead no longer exists');
        } else if (err.status === 428 || err.code === ErrorCodes.PRECONDITION_REQUIRED) {
          setErrorMsg('Revision precondition required. Please reload.');
        } else if (err.status === 429) {
          const sec = err.retryAfterSeconds;
          setErrorMsg(
            sec !== null && sec !== undefined
              ? `Too many requests. Try again in ${sec} seconds.`
              : 'Rate limit exceeded. Please try again later.',
          );
        } else {
          setErrorMsg(err.message || 'Failed to update status.');
        }
      } else {
        setErrorMsg('Network error. Failed to update status.');
      }
    } finally {
      setSaving(false);
    }
  };

  const reloadLatestLead = async () => {
    try {
      const fresh = await getLead(leadId);
      onStatusUpdated(fresh.data);
      setSelectedStatus(fresh.data.status);
      setConflict(false);
      setErrorMsg(null);
      announce('Latest lead data reloaded');
    } catch (err: unknown) {
      if (err instanceof ApiError && (err.status === 404 || err.code === ErrorCodes.NOT_FOUND)) {
        setIs404(true);
        setErrorMsg('This lead no longer exists');
      } else {
        setErrorMsg('Failed to reload latest lead data.');
      }
    }
  };

  const handleReloadClick = () => {
    if (isDirty) {
      setShowConfirmReload(true);
    } else {
      void reloadLatestLead();
    }
  };

  const handleConfirmReload = () => {
    setShowConfirmReload(false);
    void reloadLatestLead();
  };

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs space-y-4">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate border-b border-border pb-2">
        Status Management
      </h2>

      {conflict && (
        <div className="space-y-3">
          <Alert variant="warn">This lead was changed by someone else</Alert>
          <div className="flex items-center gap-3">
            <Button variant="secondary" onClick={handleReloadClick}>
              Reload latest
            </Button>
            <Button variant="secondary" onClick={() => setConflict(false)}>
              Keep editing
            </Button>
          </div>
        </div>
      )}

      {errorMsg && !conflict && (
        <Alert variant="danger">
          {errorMsg}
          {is404 && (
            <div className="mt-2">
              <a href="/leads" className="text-blue underline font-medium">
                Back to leads
              </a>
            </div>
          )}
        </Alert>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end gap-4 max-w-md">
        <div className="flex-1">
          <Select
            id="lead-status-select"
            label="Change status"
            value={selectedStatus}
            onChange={handleStatusChange}
            options={VALID_STATUSES.map((s) => ({ value: s, label: s }))}
          />
        </div>
        <Button
          variant="primary"
          onClick={handleSave}
          disabled={!isDirty || saving}
        >
          {saving ? 'Saving...' : 'Save status'}
        </Button>
      </div>

      <ConfirmDialog
        isOpen={showConfirmReload}
        title="Discard unsaved changes?"
        description="Reloading the latest lead data will discard your pending changes. Are you sure you want to reload?"
        confirmLabel="Confirm reload"
        cancelLabel="Keep editing"
        onConfirm={handleConfirmReload}
        onCancel={() => setShowConfirmReload(false)}
      />
    </div>
  );
}
