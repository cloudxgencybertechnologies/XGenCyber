import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SessionItem } from '@site/shared';
import { useAuth } from '../../auth/AuthContext.js';
import { listSessions, revokeSession, ApiError } from '../../api/client.js';
import { Button, Alert, ConfirmDialog } from '../../components/common/index.js';

export function ActiveSessionsCard(): React.JSX.Element {
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [sessionsSuccess, setSessionsSuccess] = useState<string | null>(null);

  const [sessionToRevoke, setSessionToRevoke] = useState<SessionItem | null>(null);
  const [revoking, setRevoking] = useState(false);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError(null);
    try {
      const data = await listSessions();
      setSessions(data.sessions);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        return;
      }
      setSessionsError(
        err instanceof Error ? err.message : 'Failed to retrieve active sessions.',
      );
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const handleRevokeConfirm = async () => {
    if (!sessionToRevoke) return;
    setRevoking(true);
    setSessionsError(null);
    setSessionsSuccess(null);

    try {
      const result = await revokeSession(sessionToRevoke.publicId);
      if (result.loggedOut || sessionToRevoke.isCurrent) {
        await logout();
        navigate('/login', {
          replace: true,
          state: { message: 'Session revoked. Please sign in again.' },
        });
        return;
      }

      setSessionsSuccess(`Session ${sessionToRevoke.publicId} revoked successfully.`);
      setSessionToRevoke(null);
      await loadSessions();
    } catch (err: unknown) {
      setSessionsError(
        err instanceof Error ? err.message : 'Failed to revoke session.',
      );
    } finally {
      setRevoking(false);
    }
  };

  return (
    <>
      <div className="bg-white rounded-[var(--radius-card)] border border-border p-6 shadow-sm space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">Active Sessions</h2>
            <p className="text-sm text-slate mt-1">
              Manage all active browser sessions authenticated to your administrator account.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadSessions()}
            disabled={sessionsLoading}
          >
            Refresh
          </Button>
        </div>

        {sessionsSuccess ? <Alert variant="success">{sessionsSuccess}</Alert> : null}
        {sessionsError ? <Alert variant="danger">{sessionsError}</Alert> : null}

        {sessionsLoading ? (
          <div className="py-8 text-center text-slate text-sm animate-pulse">
            Loading active sessions...
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-8 text-center text-slate text-sm">
            No active sessions found.
          </div>
        ) : (
          <div className="overflow-x-auto border border-border rounded-[var(--radius-card)]">
            <table className="min-w-full divide-y divide-border text-left text-sm font-sans">
              <thead className="bg-cream text-xs uppercase font-semibold text-slate tracking-wider">
                <tr>
                  <th scope="col" className="px-4 py-3">Device / Browser</th>
                  <th scope="col" className="px-4 py-3">IP Identity</th>
                  <th scope="col" className="px-4 py-3">Last Active</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-white text-ink">
                {sessions.map((sess) => (
                  <tr key={sess.publicId} className="hover:bg-cream/40 transition-colors">
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-ink break-all text-xs font-mono">
                          {sess.userAgent}
                        </span>
                        {sess.isCurrent ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-[var(--radius-badge)] text-xs font-semibold bg-success-bg text-success-text whitespace-nowrap">
                            Current
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-slate mt-1 font-mono">
                        ID: {sess.publicId}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top font-mono text-xs text-slate break-all">
                      {sess.ipHash}
                    </td>
                    <td className="px-4 py-3.5 align-top text-xs text-slate whitespace-nowrap">
                      <div>Seen: {new Date(sess.lastSeenAt).toLocaleString()}</div>
                      <div className="text-slate/70">Created: {new Date(sess.createdAt).toLocaleString()}</div>
                    </td>
                    <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                      <Button
                        type="button"
                        variant="danger"
                        className="px-3 py-1.5 text-xs min-h-[38px]"
                        onClick={() => setSessionToRevoke(sess)}
                      >
                        Revoke
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={Boolean(sessionToRevoke)}
        title={
          sessionToRevoke?.isCurrent
            ? 'Revoke Current Session?'
            : 'Revoke Active Session?'
        }
        description={
          sessionToRevoke?.isCurrent
            ? 'Are you sure you want to revoke your current active session? You will be signed out immediately.'
            : `Are you sure you want to revoke session ${sessionToRevoke?.publicId}? The user on that device will be signed out.`
        }
        confirmLabel={sessionToRevoke?.isCurrent ? 'Yes, Sign Out' : 'Revoke Session'}
        cancelLabel="Cancel"
        variant="danger"
        isLoading={revoking}
        onConfirm={() => void handleRevokeConfirm()}
        onCancel={() => setSessionToRevoke(null)}
      />
    </>
  );
}
