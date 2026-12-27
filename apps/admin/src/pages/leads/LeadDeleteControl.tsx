import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { deleteLead, getLead, ApiError, type AdminLeadDetail } from '../../api/client.js';
import { ErrorCodes } from '@site/shared';
import { Alert, Button, ConfirmDialog } from '../../components/common/index.js';

export interface LeadDeleteControlProps {
  leadId: string;
  leadName: string;
  revision: number;
  backUrl: string;
  expiresAt?: string | Date;
  announce: (msg: string) => void;
  onLeadReload?: (lead: AdminLeadDetail) => void;
}

export function LeadDeleteControl({
  leadId,
  leadName,
  revision,
  backUrl,
  expiresAt,
  announce,
  onLeadReload,
}: LeadDeleteControlProps): React.JSX.Element {
  const navigate = useNavigate();
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [is404, setIs404] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleDelete = async () => {
    setDeleting(true);
    setErrorMsg(null);
    setConflict(false);

    try {
      await deleteLead(leadId, revision);
      setShowConfirm(false);
      announce('Lead permanently deleted');
      navigate(backUrl, { state: { flash: 'Lead permanently deleted' } });
    } catch (err: unknown) {
      setShowConfirm(false);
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
          setErrorMsg(err.message || 'Failed to delete lead.');
        }
      } else {
        setErrorMsg('Network error. Failed to delete lead.');
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleReload = async () => {
    try {
      const fresh = await getLead(leadId);
      onLeadReload?.(fresh.data);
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

  return (
    <div className="rounded-[var(--radius-card)] border border-danger-text/20 bg-danger-bg/20 p-5 shadow-xs space-y-4">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-danger-text border-b border-danger-text/20 pb-2">
        Danger Zone
      </h2>

      {conflict && (
        <div className="space-y-3">
          <Alert variant="warn">This lead was changed by someone else</Alert>
          <div className="flex items-center gap-3">
            <Button variant="secondary" onClick={handleReload}>
              Reload latest
            </Button>
            <Button variant="secondary" onClick={() => setConflict(false)}>
              Keep
            </Button>
          </div>
        </div>
      )}

      {errorMsg && !conflict && (
        <Alert variant="danger">
          {errorMsg}
          {is404 && (
            <div className="mt-2">
              <Link to="/leads" className="text-blue underline font-medium">
                Back to leads
              </Link>
            </div>
          )}
        </Alert>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ink">Delete this lead</p>
          <p className="text-xs text-slate mt-1">
            Permanently remove this lead and all internal notes. This action cannot be undone.
          </p>
          {expiresAt && (
            <p className="text-xs text-slate/80 mt-1 italic">
              Note: Expired leads are automatically removed by data retention policy.
            </p>
          )}
        </div>
        <Button
          variant="danger"
          onClick={() => setShowConfirm(true)}
          disabled={deleting}
        >
          Delete lead
        </Button>
      </div>

      <ConfirmDialog
        isOpen={showConfirm}
        title="Delete Lead"
        description={`This permanently deletes the lead and its notes. This cannot be undone. Lead: ${leadName}`}
        confirmLabel="Confirm delete"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setShowConfirm(false)}
      />
    </div>
  );
}
