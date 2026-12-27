import type { SafeUser } from '@site/shared';

export type AuthStatus =
  | 'unknown'
  | 'anonymous'
  | 'pending_mfa'
  | 'pending_enrollment'
  | 'authenticated'
  | 'error';

export interface AuthState {
  status: AuthStatus;
  user: SafeUser | null;
  sessionExpired: boolean;
  sessionExpiredMessage: string | null;
  errorMessage: string | null;
}

export interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  verifyMfa: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  clearSessionExpired: () => void;
  retryCheckAuth: () => Promise<void>;
  setPendingEnrollment: () => void;
  setAuthenticatedUser: (user: SafeUser) => void;
  resetPendingMfa: () => void;
}
