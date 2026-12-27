import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';
import { getMe } from '../api/client.js';
import { Button, Alert, CopyButton } from '../components/common/index.js';
import { COMPANY_NAME } from '../config/site.js';

export function RecoveryCodesPage(): React.JSX.Element {
  const location = useLocation();
  const navigate = useNavigate();
  const { setAuthenticatedUser } = useAuth();

  // D5: Codes live only in component state and are cleared on leaving
  const [codes] = useState<string[]>(() => {
    const stateCodes = (location.state as { codes?: string[] } | null)?.codes;
    return Array.isArray(stateCodes) ? stateCodes : [];
  });
  const [acknowledged, setAcknowledged] = useState<boolean>(false);
  const [continuing, setContinuing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Clear navigation state immediately so codes do not linger in history
  useEffect(() => {
    if (typeof window !== 'undefined' && location.state) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [location.state]);

  // D5: Warn beforeunload while codes are shown and unacknowledged
  useEffect(() => {
    if (acknowledged || codes.length === 0) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
      return '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [acknowledged, codes.length]);


  const handleDownload = () => {
    const timestamp = new Date().toISOString();
    const content =
      `================================================================\n` +
      `${COMPANY_NAME.toUpperCase()} ADMIN PORTAL - MFA BACKUP RECOVERY CODES\n` +
      `Generated: ${timestamp}\n` +
      `================================================================\n\n` +
      `Keep these one-time recovery codes in a secure location (e.g. password manager).\n` +
      `Each code can be used exactly once to log in if your authenticator device is lost.\n\n` +
      codes.map((code, idx) => `${idx + 1 < 10 ? `0${idx + 1}` : idx + 1}.  ${code}`).join('\n') +
      `\n\n================================================================\n`;

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'admin-mfa-recovery-codes.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleContinue = async () => {
    if (!acknowledged) return;
    setContinuing(true);
    setError(null);

    try {
      // D5 & User correction 2: call GET /me, set authenticated, go to /dashboard
      const user = await getMe();
      setAuthenticatedUser(user);
      navigate('/dashboard', { replace: true });
    } catch {
      setError('Unable to complete session setup. Please try clicking Continue again.');
      setContinuing(false);
    }
  };

  if (codes.length === 0) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-12">
        <div className="w-full max-w-md rounded-[var(--radius-card)] border border-border bg-white p-8 shadow-sm text-center space-y-4">
          <Alert variant="warn">
            No recovery codes available
          </Alert>
          <p className="text-sm text-slate">
            Setup was interrupted or the recovery codes were already viewed.
          </p>
          <div>
            <Link
              to="/login"
              className="inline-flex items-center justify-center rounded-[var(--radius-btn)] bg-navy px-4 py-2 min-h-[44px] text-sm font-medium text-white hover:bg-slate transition-colors"
            >
              Return to Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const allCodesText = codes.join('\n');

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-xl space-y-6 rounded-[var(--radius-card)] border border-border bg-white p-8 shadow-sm">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Save Your Backup Recovery Codes
          </h1>
          <p className="mt-2 text-sm text-slate">
            If you ever lose access to your authenticator device, these one-time codes are the only way to recover your account.
          </p>
        </div>

        <Alert variant="warn">
          <strong>Important:</strong> These codes are displayed once. If you reload or leave this page without saving them, you will need an administrator to reset your account.
        </Alert>

        {error ? <Alert variant="danger">{error}</Alert> : null}

        {/* 10 Recovery Codes in 2 columns */}
        <div className="bg-cream rounded-[var(--radius-card)] p-4 border border-border">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {codes.map((c, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between px-3 py-2 bg-white rounded border border-border/80 font-mono text-sm text-ink font-medium select-all"
              >
                <span className="text-xs text-slate font-sans mr-2">
                  {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}.
                </span>
                <span className="tracking-wider">{c}</span>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-3 border-t border-border/60 flex flex-wrap items-center justify-between gap-3">
            <CopyButton text={allCodesText} label="Copy all codes" copiedLabel="All codes copied" />
            <Button
              type="button"
              variant="secondary"
              onClick={handleDownload}
            >
              Download as .txt
            </Button>
          </div>
        </div>

        {/* Mandatory acknowledgement checkbox */}
        <div className="pt-2">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-border text-blue focus:ring-blue"
            />
            <span className="text-sm font-medium text-ink">
              I have saved these recovery codes in a secure location and understand they will not be shown again.
            </span>
          </label>
        </div>

        <div className="pt-4 border-t border-border">
          <Button
            type="button"
            variant="primary"
            className="w-full"
            disabled={!acknowledged || continuing}
            isLoading={continuing}
            onClick={handleContinue}
          >
            Continue to Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
