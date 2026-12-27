import React, { useState } from 'react';
import { Navigate, useLocation, Link } from 'react-router-dom';
import { ErrorCodes, MfaCodeSchema } from '@site/shared';
import { useAuth } from '../auth/AuthContext.js';
import { ApiError } from '../api/client.js';
import { Button, TextField, PasswordField, Alert } from '../components/common/index.js';
import { COMPANY_NAME } from '../config/site.js';

function formatLoginError(err: unknown, defaultMessage: string): string {
  if (err instanceof ApiError) {
    if (err.code === ErrorCodes.INVALID_CREDENTIALS) {
      return err.message || 'Invalid credentials.';
    }
    if (err.code === ErrorCodes.RATE_LIMITED || err.status === 429) {
      if (err.retryAfterSeconds !== undefined && err.retryAfterSeconds > 0) {
        return `${err.message || 'Too many requests'}. Please try again in ${err.retryAfterSeconds} seconds.`;
      }
      return err.message || 'Too many requests. Please try again later.';
    }
    return err.message || defaultMessage;
  }
  return defaultMessage;
}

export function LoginPage(): React.JSX.Element {
  const {
    status,
    login,
    verifyMfa,
    resetPendingMfa,
    sessionExpiredMessage,
    retryCheckAuth,
  } = useAuth();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const redirectMessage =
    (location.state as { message?: string } | null)?.message || sessionExpiredMessage;

  if (status === 'authenticated') {
    return <Navigate to="/dashboard" replace />;
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream p-4">
        <div className="w-full max-w-sm rounded-[var(--radius-card)] border border-border bg-white p-6 shadow-sm text-center">
          <p className="text-sm font-medium text-danger-text mb-4" role="alert">
            Cannot reach the server
          </p>
          <Button
            type="button"
            variant="primary"
            onClick={() => void retryCheckAuth()}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const handleCredentialsSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please provide both email and password.');
      return;
    }

    setLoading(true);
    try {
      await login(trimmedEmail, password);
    } catch (err: unknown) {
      setError(formatLoginError(err, 'Login failed. Please check your credentials.'));
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setError('Please enter your 6-digit MFA code or recovery code.');
      return;
    }

    const validation = MfaCodeSchema.safeParse(trimmedCode);
    if (!validation.success) {
      setError('Must be a 6-digit TOTP code or a valid 16-character recovery code.');
      return;
    }

    setLoading(true);
    try {
      await verifyMfa(trimmedCode);
    } catch (err: unknown) {
      setError(formatLoginError(err, 'MFA verification failed. Please check your code.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-6 rounded-[var(--radius-card)] border border-border bg-white p-8 shadow-sm">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            {COMPANY_NAME} Admin
          </h1>
          <p className="mt-2 text-sm text-slate">
            {status === 'pending_mfa'
              ? 'Enter your two-factor authentication code or backup recovery code'
              : 'Sign in to access administrative services'}
          </p>
        </div>

        {redirectMessage && (
          <Alert variant="warn">
            {redirectMessage}
          </Alert>
        )}

        {error && (
          <Alert variant="danger">
            {error}
          </Alert>
        )}

        {status === 'pending_mfa' ? (
          <form className="mt-6 space-y-4" onSubmit={handleMfaSubmit} noValidate>
            <TextField
              id="mfaCode"
              name="code"
              type="text"
              inputMode="text"
              autoComplete="one-time-code"
              required
              label="Authentication Code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              helperText="Enter the 6-digit code from your authenticator app, or a 16-character backup recovery code."
              placeholder="123456 or xxxx-xxxx-xxxx-xxxx"
              disabled={loading}
            />

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                isLoading={loading}
              >
                Verify MFA Code
              </Button>
            </div>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => {
                  resetPendingMfa();
                  setCode('');
                  setError(null);
                }}
                className="text-xs text-slate hover:text-ink font-medium transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 rounded"
              >
                Cancel and sign in as different user
              </button>
            </div>
          </form>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={handleCredentialsSubmit} noValidate>
            <TextField
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              label="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@example.com"
              disabled={loading}
            />

            <PasswordField
              id="password"
              name="password"
              autoComplete="current-password"
              required
              label="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
            />

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                isLoading={loading}
              >
                Sign In
              </Button>
            </div>

            <div className="pt-4 border-t border-border text-center text-sm">
              <Link
                to="/enroll"
                className="text-blue hover:text-blue-hover font-medium focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 rounded"
              >
                First time? Set up two-step verification
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
