import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import type { SafeUser } from '@site/shared';
import {
  getMe,
  login as apiLogin,
  verifyMfa as apiVerifyMfa,
  logout as apiLogout,
  setOnUnauthenticated,
  ApiError,
} from '../api/client.js';
import type { AuthStatus, AuthContextValue } from './types.js';

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [status, setStatus] = useState<AuthStatus>('unknown');
  const [user, setUser] = useState<SafeUser | null>(null);
  const [sessionExpired, setSessionExpired] = useState<boolean>(false);
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const clearSessionExpired = useCallback(() => {
    setSessionExpired(false);
    setSessionExpiredMessage(null);
  }, []);

  const handleUnauthenticated = useCallback(() => {
    setStatus('anonymous');
    setUser(null);
    setSessionExpired(true);
    setSessionExpiredMessage('Your session has expired. Please sign in again.');
  }, []);

  const checkAuth = useCallback(async () => {
    setStatus('unknown');
    setErrorMessage(null);
    try {
      const currentUser = await getMe();
      setUser(currentUser);
      setStatus('authenticated');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 401 || (err.status === 403 && err.code === 'MFA_REQUIRED')) {
          setUser(null);
          setStatus('anonymous');
          return;
        }
      }
      setUser(null);
      setStatus('error');
      setErrorMessage(
        err instanceof Error ? err.message : 'Cannot reach the server',
      );
    }
  }, []);

  useEffect(() => {
    setOnUnauthenticated(handleUnauthenticated);
    void checkAuth();

    return () => {
      setOnUnauthenticated(null);
    };
  }, [handleUnauthenticated, checkAuth]);

  const login = useCallback(
    async (email: string, password: string): Promise<void> => {
      clearSessionExpired();
      const result = await apiLogin({ email, password });
      if (result.stage === 'pending_mfa') {
        setStatus('pending_mfa');
      }
    },
    [clearSessionExpired],
  );

  const verifyMfa = useCallback(async (code: string): Promise<void> => {
    const result = await apiVerifyMfa({ code });
    if (result.success && result.user) {
      setUser(result.user);
      setStatus('authenticated');
    }
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiLogout();
    } finally {
      setUser(null);
      setStatus('anonymous');
      clearSessionExpired();
    }
  }, [clearSessionExpired]);

  const setPendingEnrollment = useCallback(() => {
    setStatus('pending_enrollment');
    clearSessionExpired();
  }, [clearSessionExpired]);

  const setAuthenticatedUser = useCallback(
    (authedUser: SafeUser) => {
      setUser(authedUser);
      setStatus('authenticated');
      clearSessionExpired();
    },
    [clearSessionExpired],
  );

  const resetPendingMfa = useCallback(() => {
    setStatus('anonymous');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      sessionExpired,
      sessionExpiredMessage,
      errorMessage,
      login,
      verifyMfa,
      logout,
      clearSessionExpired,
      retryCheckAuth: checkAuth,
      setPendingEnrollment,
      setAuthenticatedUser,
      resetPendingMfa,
    }),
    [
      status,
      user,
      sessionExpired,
      sessionExpiredMessage,
      errorMessage,
      login,
      verifyMfa,
      logout,
      clearSessionExpired,
      checkAuth,
      setPendingEnrollment,
      setAuthenticatedUser,
      resetPendingMfa,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
