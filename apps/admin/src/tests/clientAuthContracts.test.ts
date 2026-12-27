import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  login,
  enrollInitiate,
  enrollStart,
  enrollConfirm,
  verifyMfa,
  acceptInvite,
  logout,
  getMe,
  getCsrfToken,
  listSessions,
  revokeSession,
  changePassword,
  setCachedCsrfToken,
} from '../api/client.js';

describe('Admin API Client: Auth Contracts', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setCachedCsrfToken(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('Auth API Response Contract Tests against Real Server Responses', () => {
    const mockSafeUser = {
      id: '64f1a2b3c4d5e6f7a8b9c0d1',
      email: 'admin@example.com',
      name: 'Admin User',
      role: 'admin' as const,
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    it('contract: POST /admin/auth/login validates { stage: "pending_mfa" }', async () => {
      // Exact body from auth.ts:218
      const realBody = { stage: 'pending_mfa' };
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await login({ email: 'admin@example.com', password: 'Password123!' });
      expect(res).toEqual({ stage: 'pending_mfa' });
    });

    it('contract: POST /admin/auth/mfa/enroll/initiate validates { stage: "pending_enrollment", mfaEnrollmentRequired: true }', async () => {
      // Exact body from auth.ts:311
      const realBody = {
        stage: 'pending_enrollment',
        mfaEnrollmentRequired: true,
      };
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await enrollInitiate({
        email: 'admin@example.com',
        password: 'Password123!',
        enrollmentToken: 'valid-enrollment-token-12345678',
      });
      expect(res).toEqual({
        stage: 'pending_enrollment',
        mfaEnrollmentRequired: true,
      });
    });

    it('contract: POST /admin/auth/mfa/enroll/start validates { secret, otpauthUri }', async () => {
      // Exact body from auth.ts:344
      const realBody = {
        secret: 'JBSWY3DPEHPK3PXP',
        otpauthUri: 'otpauth://totp/Acme:admin@example.com?secret=JBSWY3DPEHPK3PXP',
      };
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await enrollStart();
      expect(res).toEqual(realBody);
    });

    it('contract: POST /admin/auth/mfa/enroll/confirm validates { success: true, recoveryCodes }', async () => {
      // Exact body from auth.ts:465
      const realBody = {
        success: true,
        recoveryCodes: [
          '1234-5678-90ab-cdef',
          '2345-6789-0abc-def1',
          '3456-7890-abcd-ef12',
          '4567-890a-bcde-f123',
          '5678-90ab-cdef-1234',
          '6789-0abc-def1-2345',
          '7890-abcd-ef12-3456',
          '890a-bcde-f123-4567',
          '90ab-cdef-1234-5678',
          '0abc-def1-2345-6789',
        ],
      };
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await enrollConfirm({ code: '123456' });
      expect(res).toEqual(realBody);
    });

    it('contract: POST /admin/auth/mfa/verify validates { success: true, user: SafeUser }', async () => {
      // Exact body from auth.ts:817
      const realBody = {
        success: true,
        user: mockSafeUser,
      };
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await verifyMfa({ code: '123456' });
      expect(res.success).toBe(true);
      expect(res.user.email).toBe(mockSafeUser.email);
    });

    it('contract: POST /admin/auth/accept-invite validates { stage: "pending_enrollment", mfaEnrollmentRequired: true }', async () => {
      // Exact body from auth.ts:942
      const realBody = {
        stage: 'pending_enrollment',
        mfaEnrollmentRequired: true,
      };
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await acceptInvite({
        token: 'invite-token-1234567890-abcdefghij',
        name: 'New Admin',
        password: 'ValidPassword123!',
      });
      expect(res).toEqual({
        stage: 'pending_enrollment',
        mfaEnrollmentRequired: true,
      });
    });

    it('contract: POST /admin/auth/logout validates { success: true }', async () => {
      // Exact body from auth.ts:978
      const realBody = { success: true };
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await logout();
      expect(res).toEqual({ success: true });
    });

    it('contract: GET /admin/auth/me validates SafeUser', async () => {
      // Exact body from auth.ts:991
      const realBody = mockSafeUser;
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await getMe();
      expect(res.id).toBe(mockSafeUser.id);
      expect(res.email).toBe(mockSafeUser.email);
    });

    it('contract: GET /admin/auth/csrf validates { csrfToken }', async () => {
      // Exact body from auth.ts:1000
      const realBody = { csrfToken: 'session-bound-csrf-token-123' };
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await getCsrfToken();
      expect(res).toEqual(realBody);
    });

    it('contract: GET /admin/auth/sessions validates { sessions: SessionItem[] }', async () => {
      // Exact body from auth.ts:1014 and session.ts:297
      const realBody = {
        sessions: [
          {
            publicId: 'session-public-id-123',
            ipHash: 'ip-hash-abc',
            userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
            createdAt: new Date().toISOString(),
            lastSeenAt: new Date().toISOString(),
            isCurrent: true,
          },
        ],
      };
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await listSessions();
      expect(res.sessions).toHaveLength(1);
      expect(res.sessions[0]?.publicId).toBe('session-public-id-123');
      expect(res.sessions[0]?.isCurrent).toBe(true);
    });

    it('contract: DELETE /admin/auth/sessions/:publicId validates { success: true, loggedOut: boolean }', async () => {
      setCachedCsrfToken('mock-csrf-token');
      // Exact bodies from auth.ts:1061 & 1085
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, loggedOut: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      const resCurrent = await revokeSession('current-sess');
      expect(resCurrent).toEqual({ success: true, loggedOut: true });

      setCachedCsrfToken('mock-csrf-token');
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, loggedOut: false }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      const resOther = await revokeSession('other-sess');
      expect(resOther).toEqual({ success: true, loggedOut: false });
    });

    it('contract: POST /admin/auth/change-password validates { success: true }', async () => {
      setCachedCsrfToken('mock-csrf-token');
      // Exact body from auth.ts:1218
      const realBody = { success: true };
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realBody), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const res = await changePassword({
        currentPassword: 'CurrentPassword123!',
        newPassword: 'BrandNewPassword123!',
      });
      expect(res).toEqual({ success: true });
    });
  });
});

