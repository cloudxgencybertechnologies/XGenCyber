import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getCsrfToken,
  getCachedCsrfToken,
  setCachedCsrfToken,
  getMe,
  login,
  verifyMfa,
  logout,
  enrollInitiate,
  enrollStart,
  enrollConfirm,
} from '../api/client.js';

describe('Admin API Client: Auth Endpoints Part 1', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setCachedCsrfToken(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('Typed Endpoint Functions', () => {
    it('getCsrfToken calls /api/v1/admin/auth/csrf and caches token', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ csrfToken: 'token-abc' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await getCsrfToken();
      expect(res.csrfToken).toBe('token-abc');
      expect(getCachedCsrfToken()).toBe('token-abc');
      const csrfCall = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(csrfCall[0]).toBe('/api/v1/admin/auth/csrf');
    });

    it('getMe validates against SafeUserSchema', async () => {
      const safeUser = {
        id: '64f1a2b3c4d5e6f7a8b9c0d1',
        email: 'admin@example.com',
        name: 'Admin User',
        role: 'admin',
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(safeUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const user = await getMe();
      expect(user.email).toBe('admin@example.com');
      expect(user.role).toBe('admin');
      expect(user.isActive).toBe(true);
    });

    it('login returns { stage: "pending_mfa" }', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ stage: 'pending_mfa' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await login({ email: 'admin@example.com', password: 'Password123!' });
      expect(res.stage).toBe('pending_mfa');
      const loginCall = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(loginCall[0]).toBe('/api/v1/admin/auth/login');
    });

    it('verifyMfa returns { success: true, user: SafeUser }', async () => {
      const safeUser = {
        id: '64f1a2b3c4d5e6f7a8b9c0d1',
        email: 'admin@example.com',
        name: 'Admin User',
        role: 'admin',
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, user: safeUser }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await verifyMfa({ code: '123456' });
      expect(res.success).toBe(true);
      expect(res.user.email).toBe('admin@example.com');
    });

    it('logout clears local cached CSRF token', async () => {
      setCachedCsrfToken('token-to-be-cleared');

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await logout();
      expect(res.success).toBe(true);
      expect(getCachedCsrfToken()).toBeNull();
    });

    it('enrollInitiate calls /api/v1/admin/auth/mfa/enroll/initiate and returns { stage: "pending_enrollment", mfaEnrollmentRequired: true }', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ stage: 'pending_enrollment', mfaEnrollmentRequired: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await enrollInitiate({
        email: 'admin@example.com',
        password: 'Password123!@#',
        enrollmentToken: 'valid-token-1234567890',
      });
      expect(res.stage).toBe('pending_enrollment');
      expect(res.mfaEnrollmentRequired).toBe(true);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/auth/mfa/enroll/initiate');
      expect(call[1].method).toBe('POST');
    });

    it('enrollStart calls /api/v1/admin/auth/mfa/enroll/start and returns { otpauthUri, secret }', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            otpauthUri: 'otpauth://totp/Acme:admin@example.com?secret=JBSWY3DPEHPK3PXP',
            secret: 'JBSWY3DPEHPK3PXP',
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await enrollStart();
      expect(res.secret).toBe('JBSWY3DPEHPK3PXP');
      expect(res.otpauthUri).toContain('otpauth://totp/');
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/auth/mfa/enroll/start');
      expect(call[1].method).toBe('POST');
    });

    it('enrollConfirm calls /api/v1/admin/auth/mfa/enroll/confirm and returns 10 recovery codes', async () => {
      const codes = [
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
      ];
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: true, recoveryCodes: codes }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await enrollConfirm({ code: '123456' });
      expect(res.success).toBe(true);
      expect(res.recoveryCodes).toHaveLength(10);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/auth/mfa/enroll/confirm');
      expect(call[1].method).toBe('POST');
    });

  });
});
