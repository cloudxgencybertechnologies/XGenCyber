import React, { useState, useEffect } from 'react';
import { useParams, useLocation, Link } from 'react-router-dom';
import { objectIdRegex } from '@site/shared';
import { getLead, ApiError, type AdminLeadDetail } from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Alert, Button } from '../components/common/index.js';
import { formatStatusBadge } from './leads/leadUtils.js';
import { LeadStatusControl } from './leads/LeadStatusControl.js';
import { LeadNotesSection } from './leads/LeadNotesSection.js';
import { LeadDeleteControl } from './leads/LeadDeleteControl.js';

export function LeadDetailPage(): React.JSX.Element {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();

  const backQuery = (location.state as { from?: string } | null)?.from;
  const backUrl = backQuery ? `/leads?${backQuery}` : '/leads';

  const isValidId = Boolean(id && objectIdRegex.test(id));

  const [announcement, setAnnouncement] = useState('');
  const announce = (msg: string) => setAnnouncement(msg);

  const { data, loading, error, retry } = useApiQuery(
    (signal) => (isValidId && id ? getLead(id, signal) : Promise.reject(new Error('Invalid ID'))),
    [id, isValidId],
  );

  const [lead, setLead] = useState<AdminLeadDetail | null>(null);

  useEffect(() => {
    if (data?.data) {
      setLead(data.data);
    }
  }, [data]);

  if (!isValidId) {
    return (
      <div className="space-y-4">
        <div className="border-b border-border pb-4">
          <Link
            to="/leads"
            className="text-sm font-medium text-blue hover:text-ink transition-colors min-h-[44px] inline-flex items-center"
          >
            &larr; Back to leads
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">Lead Details</h1>
        </div>
        <Alert variant="danger">Invalid lead ID</Alert>
      </div>
    );
  }

  if (loading && !lead) {
    return (
      <div className="space-y-4">
        <div className="border-b border-border pb-4">
          <Link
            to={backUrl}
            className="text-sm font-medium text-blue hover:text-ink transition-colors min-h-[44px] inline-flex items-center"
          >
            &larr; Back to leads
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">Loading Lead...</h1>
        </div>
        <div className="rounded-[var(--radius-card)] border border-border bg-white p-8 text-center text-slate">
          Loading lead details...
        </div>
      </div>
    );
  }

  if (error && !lead) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="space-y-4">
        <div className="border-b border-border pb-4">
          <Link
            to={backUrl}
            className="text-sm font-medium text-blue hover:text-ink transition-colors min-h-[44px] inline-flex items-center"
          >
            &larr; Back to leads
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">Lead Details</h1>
        </div>
        <Alert variant={isNotFound ? 'warn' : 'danger'}>
          {isNotFound ? 'This lead no longer exists' : error.message || 'Failed to load lead.'}
        </Alert>
        {!isNotFound && (
          <Button variant="secondary" onClick={retry}>
            Retry
          </Button>
        )}
      </div>
    );
  }

  if (!lead) return <div />;

  const badge = formatStatusBadge(lead.status);
  const createdDate = new Date(lead.createdAt);
  const expiresDate = new Date(lead.expiresAt);
  const consentDate = new Date(lead.consent.at);

  return (
    <div className="space-y-6">
      {/* Live Region Announcement */}
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>

      {/* Header and Back navigation */}
      <div className="border-b border-border pb-4">
        <Link
          to={backUrl}
          className="text-sm font-medium text-blue hover:text-ink transition-colors min-h-[44px] inline-flex items-center"
        >
          &larr; Back to leads
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">{lead.name}</h1>
            <p className="mt-1 text-xs text-slate font-mono">ID: {lead.id}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-[var(--radius-badge)] text-xs font-mono uppercase bg-sand text-slate font-medium">
              {lead.interestCategory}
            </span>
            <span className={`inline-flex items-center px-2.5 py-1 rounded-[var(--radius-badge)] text-xs ${badge.className}`}>
              {lead.status}
            </span>
          </div>
        </div>
      </div>

      {/* Status Management */}
      <LeadStatusControl
        key={`${lead.id}-${lead.revision}`}
        leadId={lead.id}
        currentStatus={lead.status}
        revision={lead.revision}
        onStatusUpdated={(updated) => setLead(updated)}
        announce={announce}
      />

      {/* Information Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Contact Information */}
        <div className="rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate border-b border-border pb-2">
            Contact Information
          </h2>
          <dl className="grid grid-cols-1 gap-2 text-sm">
            <div>
              <dt className="text-xs text-slate">Name</dt>
              <dd className="font-medium text-ink">{lead.name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate">Email</dt>
              <dd className="font-mono text-ink text-xs">{lead.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate">Company</dt>
              <dd className="text-ink">{lead.company ?? 'None provided'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate">Phone</dt>
              <dd className="text-ink font-mono text-xs">{lead.phone ?? 'None provided'}</dd>
            </div>
          </dl>
        </div>

        {/* Inquiry & Consent */}
        <div className="rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate border-b border-border pb-2">
            Inquiry & Policy
          </h2>
          <dl className="grid grid-cols-1 gap-2 text-sm">
            <div>
              <dt className="text-xs text-slate">Interest Category</dt>
              <dd className="font-medium text-ink capitalize">{lead.interestCategory}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate">Service Snapshot</dt>
              <dd className="text-ink">{lead.serviceTitleSnapshot ?? 'None'}</dd>
            </div>
            {lead.source?.page ? (
              <div>
                <dt className="text-xs text-slate">Source Page</dt>
                <dd className="font-mono text-xs text-ink">{lead.source.page}</dd>
              </div>
            ) : null}
            <div>
              <dt className="text-xs text-slate">Privacy Consent</dt>
              <dd className="text-ink text-xs">
                Accepted on {consentDate.toLocaleDateString()} (Policy {lead.consent.policyVersion})
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Customer Message */}
      <div className="rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate border-b border-border pb-2">
          Customer Message
        </h2>
        <div className="whitespace-pre-wrap break-words text-sm text-ink bg-sand/30 p-4 rounded-[var(--radius-card)] border border-border">
          {lead.message}
        </div>
      </div>

      {/* Internal Notes Section */}
      <LeadNotesSection
        leadId={lead.id}
        notes={lead.notes}
        onNotesUpdated={(updatedNotes) =>
          setLead((prev) => (prev ? { ...prev, notes: updatedNotes } : null))
        }
        announce={announce}
      />

      {/* Delete Lead Danger Zone */}
      <LeadDeleteControl
        leadId={lead.id}
        leadName={lead.name}
        revision={lead.revision}
        backUrl={backUrl}
        expiresAt={lead.expiresAt}
        announce={announce}
        onLeadReload={(updated) => setLead(updated)}
      />

      {/* Audit & Retention Metadata */}
      <div className="rounded-[var(--radius-card)] border border-border bg-sand/20 p-4 text-xs text-slate flex flex-wrap items-center justify-between gap-4">
        <div>
          <span>Revision: {lead.revision}</span>
          <span className="mx-2">&bull;</span>
          <span>Received: {createdDate.toLocaleString()}</span>
        </div>
        <div>
          <span>Data Retention Expiration: {expiresDate.toLocaleDateString()}</span>
        </div>
      </div>
    </div>
  );
}
