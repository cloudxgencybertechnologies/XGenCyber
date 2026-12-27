import {
  SafeUserSchema,
  LoginRequestSchema,
  MfaVerifyRequestSchema,
  MfaEnrollInitiateRequestSchema,
  MfaEnrollConfirmRequestSchema,
  AcceptInviteRequestSchema,
  ChangePasswordRequestSchema,
  SessionItemSchema,
  type SafeUser,
  type LoginRequest,
  type MfaVerifyRequest,
  type MfaEnrollInitiateRequest,
  type MfaEnrollConfirmRequest,
  type AcceptInviteRequest,
  type ChangePasswordRequest,
  type SessionItem,
  z,
} from '@site/shared';
import { apiFetch, clearCachedCsrfToken } from './core.js';

/**
 * GET /api/v1/admin/auth/me
 * Returns current authenticated user or throws 401.
 */
export async function getMe(): Promise<SafeUser> {
  const result = await apiFetch('/api/v1/admin/auth/me', SafeUserSchema, {
    method: 'GET',
  });
  return result.data;
}

const LoginResponseSchema = z.strictObject({
  stage: z.literal('pending_mfa'),
});

/**
 * POST /api/v1/admin/auth/login
 * Submits initial credentials. On success returns { stage: 'pending_mfa' }.
 */
export async function login(body: LoginRequest): Promise<{ stage: 'pending_mfa' }> {
  LoginRequestSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/auth/login', LoginResponseSchema, {
    method: 'POST',
    body,
    skipCsrf: true, // Login does not have a session cookie or CSRF token yet
  });
  return result.data;
}

const MfaVerifyResponseSchema = z.strictObject({
  success: z.literal(true),
  user: SafeUserSchema,
});

/**
 * POST /api/v1/admin/auth/mfa/verify
 * Verifies TOTP code or recovery code. On success returns { success: true, user: SafeUser }.
 */
export async function verifyMfa(body: MfaVerifyRequest): Promise<{ success: true; user: SafeUser }> {
  MfaVerifyRequestSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/auth/mfa/verify', MfaVerifyResponseSchema, {
    method: 'POST',
    body,
    skipCsrf: true, // Verification in pending_mfa does not validate CSRF
  });
  return result.data;
}

const LogoutResponseSchema = z.strictObject({
  success: z.literal(true),
});

/**
 * POST /api/v1/admin/auth/logout
 * Destroys session on the server and clears local CSRF cache.
 */
export async function logout(): Promise<{ success: true }> {
  try {
    const result = await apiFetch('/api/v1/admin/auth/logout', LogoutResponseSchema, {
      method: 'POST',
      skipCsrf: true,
    });
    return result.data;
  } finally {
    clearCachedCsrfToken();
  }
}

export const MfaEnrollInitiateResponseSchema = z.strictObject({
  stage: z.literal('pending_enrollment'),
  mfaEnrollmentRequired: z.literal(true),
});

/**
 * POST /api/v1/admin/auth/mfa/enroll/initiate
 * Submits email, password, and one-time enrollment token to start enrollment.
 * Sets temporary pending_enrollment session.
 */
export async function enrollInitiate(
  body: MfaEnrollInitiateRequest,
): Promise<{ stage: 'pending_enrollment'; mfaEnrollmentRequired: true }> {
  MfaEnrollInitiateRequestSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/auth/mfa/enroll/initiate', MfaEnrollInitiateResponseSchema, {
    method: 'POST',
    body,
    skipCsrf: true,
  });
  return result.data;
}

const MfaEnrollStartResponseSchema = z.strictObject({
  otpauthUri: z.string(),
  secret: z.string(),
});

/**
 * POST /api/v1/admin/auth/mfa/enroll/start
 * Generates temporary TOTP secret and returns otpauthUri and secret for pending enrollment session.
 */
export async function enrollStart(): Promise<{ otpauthUri: string; secret: string }> {
  const result = await apiFetch('/api/v1/admin/auth/mfa/enroll/start', MfaEnrollStartResponseSchema, {
    method: 'POST',
    skipCsrf: true,
  });
  return result.data;
}

const MfaEnrollConfirmResponseSchema = z.strictObject({
  success: z.literal(true),
  recoveryCodes: z.array(z.string()).length(10),
});

/**
 * POST /api/v1/admin/auth/mfa/enroll/confirm
 * Validates 6-digit TOTP code against pending secret, promotes session to authenticated,
 * and returns 10 one-time recovery codes.
 */
export async function enrollConfirm(
  body: MfaEnrollConfirmRequest,
): Promise<{ success: true; recoveryCodes: string[] }> {
  MfaEnrollConfirmRequestSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/auth/mfa/enroll/confirm', MfaEnrollConfirmResponseSchema, {
    method: 'POST',
    body,
    skipCsrf: true,
  });
  return result.data;
}

export const AcceptInviteResponseSchema = z.strictObject({
  stage: z.literal('pending_enrollment'),
  mfaEnrollmentRequired: z.literal(true),
});

/**
 * POST /api/v1/admin/auth/accept-invite
 * Accepts invite token, sets name and new password, establishes pending_enrollment session.
 */
export async function acceptInvite(
  body: AcceptInviteRequest,
): Promise<{ stage: 'pending_enrollment'; mfaEnrollmentRequired: true }> {
  AcceptInviteRequestSchema.parse(body);
  const result = await apiFetch('/api/v1/admin/auth/accept-invite', AcceptInviteResponseSchema, {
    method: 'POST',
    body,
    skipCsrf: true,
  });
  return result.data;
}

const ChangePasswordResponseSchema = z.strictObject({
  success: z.literal(true),
});

/**
 * POST /api/v1/admin/auth/change-password
 * Updates password. Regenerates session ID on the server, so cached CSRF token is cleared.
 */
export async function changePassword(
  body: ChangePasswordRequest,
): Promise<{ success: true }> {
  ChangePasswordRequestSchema.parse(body);
  try {
    const result = await apiFetch('/api/v1/admin/auth/change-password', ChangePasswordResponseSchema, {
      method: 'POST',
      body,
    });
    return result.data;
  } finally {
    clearCachedCsrfToken();
  }
}

const ListSessionsResponseSchema = z.strictObject({
  sessions: z.array(SessionItemSchema),
});

/**
 * GET /api/v1/admin/auth/sessions
 * Lists all active sessions for current user.
 */
export async function listSessions(): Promise<{ sessions: SessionItem[] }> {
  const result = await apiFetch('/api/v1/admin/auth/sessions', ListSessionsResponseSchema, {
    method: 'GET',
  });
  return result.data;
}

const RevokeSessionResponseSchema = z.strictObject({
  success: z.literal(true),
  loggedOut: z.boolean(),
});

/**
 * DELETE /api/v1/admin/auth/sessions/:publicId
 * Revokes specified session. If current session is revoked (loggedOut: true), clears local CSRF token.
 */
export async function revokeSession(
  publicId: string,
): Promise<{ success: true; loggedOut: boolean }> {
  const result = await apiFetch(
    `/api/v1/admin/auth/sessions/${encodeURIComponent(publicId)}`,
    RevokeSessionResponseSchema,
    {
      method: 'DELETE',
    },
  );
  if (result.data.loggedOut) {
    clearCachedCsrfToken();
  }
  return result.data;
}
