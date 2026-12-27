import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ErrorCodes } from '@site/shared';
import {
  getCachedCsrfToken,
  setCachedCsrfToken,
  acceptInvite,
  changePassword,
  listSessions,
  revokeSession,
  enrollStart,
  enrollConfirm,
  setOnUnauthenticated,
  ApiError,
} from '../api/client.js';

describe('Admin API Client: Auth Endpoints Part 2', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setCachedCsrfToken(null);
    setOnUnauthenticated(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('Typed Endpoint Functions', () => {
    it('acceptInvite calls /api/v1/admin/auth/accept-invite and returns { stage: "pending_enrollment", mfaEnrollmentRequired: true }', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ stage: 'pending_enrollment', mfaEnrollmentRequired: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await acceptInvite({
        token: 'invite-token-1234567890-abcdefghij',
        name: 'New Admin',
        password: 'ValidPassword123!',
      });
      expect(res.stage).toBe('pending_enrollment');
      expect(res.mfaEnrollmentRequired).toBe(true);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/auth/accept-invite');
      expect(call[1].method).toBe('POST');
    });

    it('changePassword calls /api/v1/admin/auth/change-password, attaches CSRF, and clears cached CSRF token', async () => {
      setCachedCsrfToken('old-csrf-token');
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await changePassword({
        currentPassword: 'CurrentPassword123!',
        newPassword: 'BrandNewPassword123!',
      });
      expect(res.success).toBe(true);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/auth/change-password');
      expect((call[1].headers as Record<string, string>)['X-CSRF-Token']).toBe('old-csrf-token');
      // Old CSRF token MUST be cleared because session ID was regenerated
      expect(getCachedCsrfToken()).toBeNull();
    });

    it('listSessions calls GET /api/v1/admin/auth/sessions and returns sessions array', async () => {
      const mockSessions = [
        {
          publicId: 'sess-1',
          ipHash: 'abc',
          userAgent: 'Mozilla/5.0',
          createdAt: new Date().toISOString(),
          lastSeenAt: new Date().toISOString(),
          isCurrent: true,
        },
      ];
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sessions: mockSessions }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await listSessions();
      expect(res.sessions).toHaveLength(1);
      expect(res.sessions[0]?.publicId).toBe('sess-1');
      expect(res.sessions[0]?.isCurrent).toBe(true);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/auth/sessions');
      expect(call[1].method).toBe('GET');
    });

    it('revokeSession calls DELETE /api/v1/admin/auth/sessions/:publicId with CSRF and clears CSRF if loggedOut: true', async () => {
      setCachedCsrfToken('valid-csrf');
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, loggedOut: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await revokeSession('sess-current');
      expect(res.success).toBe(true);
      expect(res.loggedOut).toBe(true);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/auth/sessions/sess-current');
      expect(call[1].method).toBe('DELETE');
      expect((call[1].headers as Record<string, string>)['X-CSRF-Token']).toBe('valid-csrf');
      expect(getCachedCsrfToken()).toBeNull();
    });

    it('revokeSession keeps CSRF token when revoking other session (loggedOut: false)', async () => {
      setCachedCsrfToken('valid-csrf');
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, loggedOut: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await revokeSession('sess-other');
      expect(res.success).toBe(true);
      expect(res.loggedOut).toBe(false);
      expect(getCachedCsrfToken()).toBe('valid-csrf');
    });

    it('does not trigger onUnauthenticated on 401 from enroll/start or enroll/confirm', async () => {
      const handler = vi.fn();
      setOnUnauthenticated(handler);

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: ErrorCodes.UNAUTHENTICATED, message: 'Pending session expired' },
          }),
          {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      let caughtErr: ApiError | null = null;
      try {
        await enrollStart();
      } catch (err) {
        caughtErr = err as ApiError;
      }
      expect(caughtErr).toBeInstanceOf(ApiError);
      expect(caughtErr?.status).toBe(401);
      expect(handler).not.toHaveBeenCalled();

      try {
        await enrollConfirm({ code: '123456' });
      } catch (err) {
        caughtErr = err as ApiError;
      }
      expect(caughtErr).toBeInstanceOf(ApiError);
      expect(caughtErr?.status).toBe(401);
      expect(handler).not.toHaveBeenCalled();
    });
  });

});
