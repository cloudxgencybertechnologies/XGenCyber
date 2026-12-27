import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.js';
import type { AuthStatus } from './types.js';

export interface RequireStageProps {
  stage: AuthStatus | AuthStatus[];
  redirectTo?: string;
}

export function RequireStage({
  stage,
  redirectTo = '/login',
}: RequireStageProps): React.JSX.Element | null {
  const { status, sessionExpired, sessionExpiredMessage, retryCheckAuth } = useAuth();
  const location = useLocation();

  if (status === 'unknown') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream p-4">
        <p className="text-sm font-medium text-slate animate-pulse" role="status">
          Checking authentication...
        </p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream p-4">
        <div className="w-full max-w-sm rounded-card border border-border bg-white p-6 shadow-sm text-center">
          <p className="text-sm font-medium text-danger-text mb-4" role="alert">
            Cannot reach the server
          </p>
          <button
            type="button"
            onClick={() => void retryCheckAuth()}
            className="inline-flex items-center justify-center rounded-btn bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-slate transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const allowed = Array.isArray(stage) ? stage.includes(status) : status === stage;

  if (!allowed) {
    let message: string | null = null;
    if (sessionExpired) {
      message = sessionExpiredMessage;
    } else if (
      stage === 'pending_enrollment' ||
      (Array.isArray(stage) && stage.includes('pending_enrollment'))
    ) {
      message =
        'Setup was interrupted. Sign in again or ask an administrator to reissue your enrollment token.';
    }

    return (
      <Navigate
        to={redirectTo}
        replace
        state={{
          from: location.pathname,
          message,
        }}
      />
    );
  }

  return <Outlet />;
}
