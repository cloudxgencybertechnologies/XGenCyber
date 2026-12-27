import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  inviteUser,
  resetUserMfa,
  InviteUserResponseSchema,
  ResetUserMfaResponseSchema,
  setOnUnauthenticated,
} from '../api/client.js';

describe('Admin API Client: Users Invite & Reset MFA (M8g2 ITEM B, D1)', () => {
  const sampleUser = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    email: 'newadmin@example.com',
    name: 'New Administrator',
    role: 'admin',
    isActive: true,
    lastLoginAt: null,
    createdAt: '2026-10-17T12:00:00.000Z',
    updatedAt: '2026-10-17T12:00:00.000Z',
  };

  const jsonRes = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });

  const mockWithCsrf = (responder: (url: string, init?: RequestInit) => Response) =>
    vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.includes('/auth/csrf')) return jsonRes({ csrfToken: 'fake-csrf-token' });
      return responder(url, init);
    });

  let originalFetch: typeof globalThis.fetch;
  beforeEach(() => { originalFetch = globalThis.fetch; });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    setOnUnauthenticated(null);
  });

  describe('inviteUser Contract', () => {
    it('sends POST to /api/v1/admin/users/invite with exact body without If-Match header and returns { success: true, user }', async () => {
      let requestedUrl = '';
      let requestedMethod = '';
      let requestedBody: unknown;
      let requestedHeaders: HeadersInit | undefined;

      globalThis.fetch = mockWithCsrf((url, init) => {
        requestedUrl = url;
        requestedMethod = init?.method ?? 'GET';
        requestedBody = init?.body ? JSON.parse(init.body as string) : undefined;
        requestedHeaders = init?.headers;
        return jsonRes({ success: true, user: sampleUser }, 201);
      });

      const res = await inviteUser({
        email: 'newadmin@example.com',
        name: 'New Administrator',
        role: 'admin',
        currentPassword: 'currentPassword123!',
      });

      expect(requestedUrl).toBe('/api/v1/admin/users/invite');
      expect(requestedMethod).toBe('POST');
      expect(requestedBody).toEqual({
        email: 'newadmin@example.com',
        name: 'New Administrator',
        role: 'admin',
        currentPassword: 'currentPassword123!',
      });

      const headersRecord = requestedHeaders as Record<string, string>;
      expect(headersRecord['If-Match']).toBeUndefined();
      expect(headersRecord['if-match']).toBeUndefined();
      expect(res.success).toBe(true);
      expect(res.user.email).toBe('newadmin@example.com');
      expect(InviteUserResponseSchema.safeParse(res).success).toBe(true);
    });

    it('rejects invalid request body client-side before sending network request', async () => {
      const fetchMock = vi.fn();
      globalThis.fetch = fetchMock;

      await expect(
        // @ts-expect-error testing invalid payload
        inviteUser({ email: 'not-an-email', name: '', role: 'unknown', currentPassword: '' }),
      ).rejects.toThrow();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('handles 409 CONFLICT user already exists error', async () => {
      globalThis.fetch = mockWithCsrf(() =>
        jsonRes({ error: { code: 'CONFLICT', message: 'User with this email already exists' } }, 409),
      );

      await expect(
        inviteUser({
          email: 'existing@example.com',
          name: 'Existing User',
          role: 'admin',
          currentPassword: 'currentPassword123!',
        }),
      ).rejects.toMatchObject({
        status: 409,
        code: 'CONFLICT',
        message: 'User with this email already exists',
      });
    });

    it('handles 400 INVALID_CURRENT_PASSWORD error', async () => {
      globalThis.fetch = mockWithCsrf(() =>
        jsonRes({ error: { code: 'INVALID_CURRENT_PASSWORD', message: 'Current password is incorrect' } }, 400),
      );

      await expect(
        inviteUser({
          email: 'new@example.com',
          name: 'New User',
          role: 'admin',
          currentPassword: 'wrongPassword!',
        }),
      ).rejects.toMatchObject({
        status: 400,
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'Current password is incorrect',
      });
    });

    it('handles 401 REAUTH_LIMIT_EXCEEDED session terminated error', async () => {
      const unauthHandler = vi.fn();
      setOnUnauthenticated(unauthHandler);

      globalThis.fetch = mockWithCsrf(() =>
        jsonRes({ error: { code: 'REAUTH_LIMIT_EXCEEDED', message: 'Too many incorrect password attempts. Session terminated.' } }, 401),
      );

      await expect(
        inviteUser({
          email: 'new@example.com',
          name: 'New User',
          role: 'admin',
          currentPassword: 'wrongPasswordAgain!',
        }),
      ).rejects.toMatchObject({
        status: 401,
        code: 'REAUTH_LIMIT_EXCEEDED',
        message: 'Too many incorrect password attempts. Session terminated.',
      });
      expect(unauthHandler).toHaveBeenCalledTimes(1);
    });
  });

  describe('resetUserMfa Contract', () => {
    const validUserId = '64f1a2b3c4d5e6f7a8b9c0d1';

    it('rejects invalid ObjectId before sending any network request', async () => {
      const fetchMock = vi.fn();
      globalThis.fetch = fetchMock;

      await expect(
        resetUserMfa('invalid-id', { currentPassword: 'currentPassword123!' }),
      ).rejects.toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('sends POST to /api/v1/admin/users/:id/reset-mfa with exact body without If-Match and returns { success, message, enrollmentToken }', async () => {
      let requestedUrl = '';
      let requestedMethod = '';
      let requestedBody: unknown;
      let requestedHeaders: HeadersInit | undefined;

      globalThis.fetch = mockWithCsrf((url, init) => {
        requestedUrl = url;
        requestedMethod = init?.method ?? 'GET';
        requestedBody = init?.body ? JSON.parse(init.body as string) : undefined;
        requestedHeaders = init?.headers;
        return jsonRes({
          success: true,
          message: 'MFA reset successfully. User must enroll again.',
          enrollmentToken: 'enrollment-token-1234567890abcdef',
        });
      });

      const res = await resetUserMfa(validUserId, { currentPassword: 'currentPassword123!' });

      expect(requestedUrl).toBe(`/api/v1/admin/users/${validUserId}/reset-mfa`);
      expect(requestedMethod).toBe('POST');
      expect(requestedBody).toEqual({ currentPassword: 'currentPassword123!' });

      const headersRecord = requestedHeaders as Record<string, string>;
      expect(headersRecord['If-Match']).toBeUndefined();
      expect(headersRecord['if-match']).toBeUndefined();
      expect(res.success).toBe(true);
      expect(res.enrollmentToken).toBe('enrollment-token-1234567890abcdef');
      expect(ResetUserMfaResponseSchema.safeParse(res).success).toBe(true);
    });

    it('handles 404 NOT_FOUND user not found error', async () => {
      globalThis.fetch = mockWithCsrf(() =>
        jsonRes({ error: { code: 'NOT_FOUND', message: 'User not found' } }, 404),
      );

      await expect(
        resetUserMfa(validUserId, { currentPassword: 'currentPassword123!' }),
      ).rejects.toMatchObject({
        status: 404,
        code: 'NOT_FOUND',
        message: 'User not found',
      });
    });

    it('handles 400 INVALID_CURRENT_PASSWORD and 401 REAUTH_LIMIT_EXCEEDED on resetUserMfa', async () => {
      const unauthHandler = vi.fn();
      setOnUnauthenticated(unauthHandler);

      globalThis.fetch = mockWithCsrf(() =>
        jsonRes({ error: { code: 'INVALID_CURRENT_PASSWORD', message: 'Current password is incorrect' } }, 400),
      );

      await expect(
        resetUserMfa(validUserId, { currentPassword: 'wrongPassword!' }),
      ).rejects.toMatchObject({ status: 400, code: 'INVALID_CURRENT_PASSWORD' });

      globalThis.fetch = mockWithCsrf(() =>
        jsonRes({ error: { code: 'REAUTH_LIMIT_EXCEEDED', message: 'Too many incorrect password attempts. Session terminated.' } }, 401),
      );

      await expect(
        resetUserMfa(validUserId, { currentPassword: 'wrongPasswordAgain!' }),
      ).rejects.toMatchObject({ status: 401, code: 'REAUTH_LIMIT_EXCEEDED' });
      expect(unauthHandler).toHaveBeenCalledTimes(1);
    });
  });
});
