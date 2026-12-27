import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ErrorCodes } from '@site/shared';
import { useAuth } from '../auth/AuthContext.js';
import { enrollInitiate, ApiError } from '../api/client.js';
import { Button, TextField, PasswordField, Alert } from '../components/common/index.js';

export function EnrollPage(): React.JSX.Element {
  const navigate = useNavigate();
  const { setPendingEnrollment } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState(() => {
    if (typeof window === 'undefined') return '';
    const searchParams = new URLSearchParams(window.location.search);
    return searchParams.get('token') || '';
  });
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

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    const trimmedToken = token.trim();

    if (!trimmedEmail) {
      setError('Please enter your administrator email.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (!trimmedToken) {
      setError('Please enter your MFA enrollment token.');
      return;
    }
    if (trimmedToken.length < 16) {
      setError('Enrollment token must be at least 16 characters.');
      return;
    }

    setLoading(true);
    try {
      await enrollInitiate({
        email: trimmedEmail,
        password,
        enrollmentToken: trimmedToken,
      });
      setPendingEnrollment();
      navigate('/enroll/setup', { replace: true });
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === ErrorCodes.INVALID_CREDENTIALS) {
          setError(err.message || 'Invalid email, password, or enrollment token.');
        } else if (err.code === ErrorCodes.RATE_LIMITED || err.status === 429) {
          const waitTime = err.retryAfterSeconds ? ` in ${err.retryAfterSeconds} seconds` : ' later';
          setError(`Too many attempts. Please try again${waitTime}.`);
        } else {
          setError(err.message || 'Failed to initiate MFA enrollment.');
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
            Set Up Two-Factor Authentication
          </h1>
          <p className="mt-2 text-sm text-slate">
            Enter your credentials and the one-time enrollment token provided by your administrator.
          </p>
        </div>

        {error ? (
          <Alert variant="danger">
            {error}
          </Alert>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <TextField
            id="enroll-email"
            type="email"
            label="Email address"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
          />

          <PasswordField
            id="enroll-password"
            label="Password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
          />

          <TextField
            id="enroll-token"
            label="One-Time Enrollment Token"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            disabled={loading}
            helperText="Check your CLI output or contact an admin if you need a token reissued."
          />

          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              isLoading={loading}
            >
              Verify and Continue
            </Button>
          </div>
        </form>

        <div className="pt-4 border-t border-border text-center text-sm">
          <Link
            to="/login"
            className="text-blue hover:text-blue-hover font-medium focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 rounded"
          >
            Already have MFA set up? Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
