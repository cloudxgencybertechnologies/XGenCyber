import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorCodes } from '@site/shared';
import { useAuth } from '../auth/AuthContext.js';
import { acceptInvite, ApiError } from '../api/client.js';
import { Button, TextField, PasswordField, Alert } from '../components/common/index.js';

export function AcceptInvitePage(): React.JSX.Element {
  const navigate = useNavigate();
  const { setPendingEnrollment } = useAuth();

  const [name, setName] = useState('');
  const [token, setToken] = useState(() => {
    if (typeof window === 'undefined') return '';
    const searchParams = new URLSearchParams(window.location.search);
    return searchParams.get('token') || '';
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // D3: Read token once into state, then immediately strip it from the URL
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const urlToken = searchParams.get('token');
    if (urlToken) {
      setToken(urlToken);
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const passwordLengthValid = password.length >= 12;
  const passwordMaxValid = password.length > 0 && password.length <= 128;

  const passwordHints = [
    {
      label: 'At least 12 characters',
      valid: passwordLengthValid,
    },
    {
      label: 'At most 128 characters',
      valid: passwordMaxValid,
    },
    {
      label: 'Not a common password (server-verified)',
      valid: false,
    },
    {
      label: 'Must not contain parts of your name or email (server-verified)',
      valid: false,
    },
  ];

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const trimmedToken = token.trim();

    if (!trimmedToken) {
      setError('Invite token is required.');
      return;
    }
    if (trimmedToken.length < 32) {
      setError('Invalid invite token format.');
      return;
    }
    if (!trimmedName) {
      setError('Full name is required.');
      return;
    }
    if (!password) {
      setError('Password is required.');
      return;
    }
    if (password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await acceptInvite({
        token: trimmedToken,
        name: trimmedName,
        password,
      });
      setPendingEnrollment();
      navigate('/enroll/setup', { replace: true });
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === ErrorCodes.INVALID_PASSWORD) {
          setError(err.message || 'Password does not meet complexity requirements.');
        } else if (err.code === ErrorCodes.NOT_FOUND || err.code === ErrorCodes.INVALID_CREDENTIALS) {
          setError(err.message || 'Invitation token is invalid or has expired.');
        } else if (err.code === ErrorCodes.RATE_LIMITED || err.status === 429) {
          const waitTime = err.retryAfterSeconds ? ` in ${err.retryAfterSeconds} seconds` : ' later';
          setError(`Too many requests. Please try again${waitTime}.`);
        } else {
          setError(err.message || 'Failed to accept invitation.');
        }
      } else {
        setError('Network error. Unable to reach the server.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-cream px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-6 rounded-[var(--radius-card)] border border-border bg-white p-8 shadow-sm">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Accept Administrator Invitation
          </h1>
          <p className="mt-2 text-sm text-slate">
            Complete your profile and set a secure password to activate your account.
          </p>
        </div>

        {error ? (
          <Alert variant="danger">
            {error}
          </Alert>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <TextField
            id="invite-token"
            label="Invitation Token"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            disabled={loading}
            helperText="Supplied in your invitation link."
          />

          <TextField
            id="invite-name"
            label="Full Name"
            required
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={loading}
          />

          <PasswordField
            id="invite-password"
            label="Create Password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            hints={passwordHints}
          />

          <PasswordField
            id="invite-confirm-password"
            label="Confirm Password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={loading}
          />

          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              isLoading={loading}
            >
              Activate Account & Continue
            </Button>
          </div>
        </form>

        <div className="pt-4 border-t border-border text-center text-sm">
          <Link
            to="/login"
            className="text-blue hover:text-blue-hover font-medium focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 rounded"
          >
            Already active? Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
