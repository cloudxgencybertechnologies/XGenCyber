import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ErrorCodes } from '@site/shared';
import { enrollStart, enrollConfirm, ApiError } from '../api/client.js';
import { Button, TextField, Alert, CopyButton } from '../components/common/index.js';

export function EnrollSetupPage(): React.JSX.Element {
  const navigate = useNavigate();

  const [otpauthUri, setOtpauthUri] = useState<string>('');
  const [secret, setSecret] = useState<string>('');
  const [code, setCode] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);

  // Keep pending promise in a ref so it is called exactly once per attempt across StrictMode runs
  const enrollPromiseRef = useRef<Promise<{ otpauthUri: string; secret: string }> | null>(null);

  useEffect(() => {
    let isCurrentEffect = true;

    if (!enrollPromiseRef.current) {
      enrollPromiseRef.current = enrollStart();
    }

    // 15 second timeout guard
    const timer = setTimeout(() => {
      if (isCurrentEffect) {
        setLoading(false);
        setError('Could not generate the setup key. Go back and try again.');
      }
    }, 15000);

    enrollPromiseRef.current
      .then((result) => {
        if (isCurrentEffect) {
          clearTimeout(timer);
          setOtpauthUri(result.otpauthUri);
          setSecret(result.secret);
          setLoading(false);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (isCurrentEffect) {
          clearTimeout(timer);
          setLoading(false);
          if (err instanceof ApiError && err.status === 401) {
            setSessionExpired(true);
          } else {
            setError(
              err instanceof Error && err.message
                ? err.message
                : 'Could not generate the setup key. Go back and try again.',
            );
          }
        }
      });

    return () => {
      isCurrentEffect = false;
      clearTimeout(timer);
    };
  }, [retryCount]);

  const handleRetry = () => {
    enrollPromiseRef.current = null;
    setError(null);
    setLoading(true);
    setRetryCount((c) => c + 1);
  };

  const handleConfirmSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setError('Please enter the 6-digit code from your authenticator app.');
      return;
    }
    if (!/^\d{6}$/.test(trimmedCode)) {
      setError('Code must be exactly 6 digits.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await enrollConfirm({ code: trimmedCode });
      // Navigate to recovery screen with codes in memory state
      navigate('/enroll/recovery', {
        replace: true,
        state: { codes: result.recoveryCodes },
      });
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setSessionExpired(true);
        } else if (err.code === ErrorCodes.INVALID_CREDENTIALS) {
          setError('Invalid 6-digit verification code. Please check your authenticator and try again.');
        } else if (err.code === ErrorCodes.RATE_LIMITED || err.status === 429) {
          const waitTime = err.retryAfterSeconds ? ` in ${err.retryAfterSeconds} seconds` : ' later';
          setError(`Too many attempts. Please try again${waitTime}.`);
        } else {
          setError(err.message || 'Verification failed. Please try again.');
        }
      } else {
        setError('Network error. Unable to reach the server.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (sessionExpired) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-12">
        <div className="w-full max-w-md rounded-[var(--radius-card)] border border-border bg-white p-8 shadow-sm text-center space-y-4">
          <Alert variant="warn">
            Setup session expired, start again
          </Alert>
          <p className="text-sm text-slate">
            Your temporary setup session timed out for security. Please restart enrollment.
          </p>
          <div>
            <Link
              to="/enroll"
              className="inline-flex items-center justify-center rounded-[var(--radius-btn)] bg-navy px-4 py-2 min-h-[44px] text-sm font-medium text-white hover:bg-slate transition-colors focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2"
            >
              Restart Setup
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Format secret in 4-character chunks for human readability
  const formattedSecret = secret.match(/.{1,4}/g)?.join(' ') || secret;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-lg space-y-6 rounded-[var(--radius-card)] border border-border bg-white p-8 shadow-sm">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Scan Two-Factor QR Code
          </h1>
          <p className="mt-2 text-sm text-slate">
            Open your authenticator app (such as 1Password, Google Authenticator, or Aegis) and scan this QR code.
          </p>
        </div>

        {error ? (
          <div className="space-y-4">
            <Alert variant="danger">
              {error}
            </Alert>
            {!otpauthUri && !secret ? (
              <div className="flex items-center justify-center gap-3 pt-1">
                <Button type="button" variant="primary" onClick={handleRetry}>
                  Retry
                </Button>
                <Link
                  to="/enroll"
                  className="inline-flex items-center justify-center rounded-[var(--radius-btn)] border border-border bg-white px-4 py-2 min-h-[44px] text-sm font-medium text-ink hover:bg-cream transition-colors focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2"
                >
                  Go back
                </Link>
              </div>
            ) : null}
          </div>
        ) : null}

        {loading ? (
          <div className="py-12 text-center text-slate text-sm animate-pulse">
            Generating setup key...
          </div>
        ) : !otpauthUri && !secret ? null : (
          <div className="space-y-6">
            {/* D4: QR Code rendered purely locally via SVG with zero network requests */}
            <div className="flex justify-center p-4 bg-white border border-border rounded-[var(--radius-card)] shadow-xs">
              {otpauthUri ? (
                <QRCodeSVG
                  value={otpauthUri}
                  size={200}
                  level="M"
                  title="MFA Authenticator QR Code"
                />
              ) : null}
            </div>

            {/* Secret key fallback */}
            <div className="rounded-[var(--radius-btn)] bg-cream p-4 border border-border">
              <span className="block text-xs font-medium text-slate uppercase tracking-wider mb-1">
                Unable to scan? Enter key manually
              </span>
              <div className="flex items-center justify-between gap-2 mt-1">
                <code className="text-sm font-mono font-semibold text-ink tracking-wider break-all select-all">
                  {formattedSecret}
                </code>
                {secret ? <CopyButton text={secret} label="Copy key" /> : null}
              </div>
            </div>

            {/* Confirmation form */}
            <form onSubmit={handleConfirmSubmit} noValidate className="space-y-4 pt-2">
              <TextField
                id="enroll-code"
                label="Enter 6-digit Code"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                disabled={submitting}
                helperText="Enter the temporary code currently displayed in your authenticator app."
              />

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  isLoading={submitting}
                >
                  Confirm and Activate
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
