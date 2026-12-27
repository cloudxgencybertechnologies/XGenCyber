import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  listUsers,
  updateUserStatus,
  ListUsersResponseSchema,
  setOnUnauthenticated,
} from '../api/client.js';

describe('Admin API Client: Users (ITEM B, D1)', () => {
  const sampleUser = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    email: 'admin@example.com',
    name: 'Primary Admin',
    role: 'admin',
    isActive: true,
    lastLoginAt: '2026-10-17T10:00:00.000Z',
    createdAt: '2026-10-01T08:00:00.000Z',
    updatedAt: '2026-10-17T10:00:00.000Z',
  };

  const sampleEditor = {
    id: '64f1a2b3c4d5e6f7a8b9c0d2',
    email: 'editor@example.com',
    name: 'Staff Editor',
    role: 'editor',
    isActive: false,
    lastLoginAt: null,
    createdAt: '2026-10-05T09:00:00.000Z',
    updatedAt: '2026-10-10T12:00:00.000Z',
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
    vi.restoreAllMocks();
  });

  describe('listUsers Contract', () => {
    it('calls GET /api/v1/admin/users and parses { users: SafeUser[] } correctly', async () => {
      let requestedUrl = '';
      let requestedMethod = '';
      globalThis.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        requestedUrl = url;
        requestedMethod = init?.method || 'GET';
        return jsonRes({ users: [sampleUser, sampleEditor] });
      });

      const res = await listUsers();
      expect(requestedUrl).toBe('/api/v1/admin/users');
      expect(requestedMethod).toBe('GET');
      expect(res.users).toHaveLength(2);
      expect(res.users[0]?.id).toBe('64f1a2b3c4d5e6f7a8b9c0d1');
      expect(res.users[0]?.role).toBe('admin');
      expect(res.users[0]?.lastLoginAt).toBeInstanceOf(Date);
      expect(res.users[1]?.lastLoginAt).toBeNull();
    });

    it('fails schema validation if response is wrapped in data instead of users', () => {
      const result = ListUsersResponseSchema.safeParse({ data: [sampleUser] });
      expect(result.success).toBe(false);
    });

    it('handles 429 rate limit with Retry-After header and parses retryAfterSeconds', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        jsonRes({ error: { code: 'RATE_LIMITED', message: 'Too many requests' } }, 429, { 'Retry-After': '45' })
      );
      await expect(listUsers()).rejects.toMatchObject({
        status: 429,
        code: 'RATE_LIMITED',
        retryAfterSeconds: 45,
      });
    });

    it('triggers unauthenticated handler on 401', async () => {
      const on401 = vi.fn();
      setOnUnauthenticated(on401);
      globalThis.fetch = vi.fn().mockResolvedValue(
        jsonRes({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } }, 401)
      );
      try {
        await expect(listUsers()).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
        expect(on401).toHaveBeenCalledTimes(1);
      } finally {
        setOnUnauthenticated(null);
      }
    });
  });

  describe('updateUserStatus Contract', () => {
    it('sends PATCH request without If-Match header and returns { success: true, user } on deactivation', async () => {
      let requestedUrl = '';
      let requestedMethod = '';
      let requestedHeaders: HeadersInit | undefined;
      let requestedBody = '';

      globalThis.fetch = mockWithCsrf((url, init) => {
        requestedUrl = url;
        requestedMethod = init?.method || '';
        requestedHeaders = init?.headers;
        requestedBody = String(init?.body || '');
        return jsonRes({ success: true, user: { ...sampleUser, isActive: false } });
      });

      const res = await updateUserStatus(sampleUser.id, { isActive: false });
      expect(requestedUrl).toBe(`/api/v1/admin/users/${sampleUser.id}`);
      expect(requestedMethod).toBe('PATCH');
      expect(JSON.parse(requestedBody)).toEqual({ isActive: false });

      const headersRecord = requestedHeaders as Record<string, string>;
      expect(headersRecord['If-Match']).toBeUndefined();
      expect(headersRecord['if-match']).toBeUndefined();
      expect(res.success).toBe(true);
      expect(res.user.isActive).toBe(false);
    });

    it('sends PATCH request with { isActive: true } on reactivation', async () => {
      let requestedBody = '';
      globalThis.fetch = mockWithCsrf((_url, init) => {
        requestedBody = String(init?.body || '');
        return jsonRes({ success: true, user: { ...sampleEditor, isActive: true } });
      });

      const res = await updateUserStatus(sampleEditor.id, { isActive: true });
      expect(JSON.parse(requestedBody)).toEqual({ isActive: true });
      expect(res.success).toBe(true);
      expect(res.user.isActive).toBe(true);
    });

    it('rejects invalid ObjectId before sending any network request', async () => {
      const fetchSpy = vi.fn();
      globalThis.fetch = fetchSpy;
      await expect(
        updateUserStatus('not-a-valid-id', { isActive: false }),
      ).rejects.toMatchObject({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid user ID format',
      });
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('handles 400 FORBIDDEN self-deactivation error message', async () => {
      globalThis.fetch = mockWithCsrf(() =>
        jsonRes({
          error: {
            code: 'FORBIDDEN',
            message: 'An administrator cannot deactivate their own account',
          },
        }, 400)
      );
      await expect(
        updateUserStatus(sampleUser.id, { isActive: false }),
      ).rejects.toMatchObject({
        status: 400,
        code: 'FORBIDDEN',
        message: 'An administrator cannot deactivate their own account',
      });
    });

    it('handles 409 CONFLICT last active admin deactivation error message', async () => {
      globalThis.fetch = mockWithCsrf(() =>
        jsonRes({
          error: {
            code: 'CONFLICT',
            message: 'Cannot deactivate the last active administrator',
          },
        }, 409)
      );
      await expect(
        updateUserStatus(sampleUser.id, { isActive: false }),
      ).rejects.toMatchObject({
        status: 409,
        code: 'CONFLICT',
        message: 'Cannot deactivate the last active administrator',
      });
    });

    it('handles 404 NOT_FOUND user not found error', async () => {
      globalThis.fetch = mockWithCsrf(() =>
        jsonRes({ error: { code: 'NOT_FOUND', message: 'User not found' } }, 404)
      );
      await expect(
        updateUserStatus(sampleUser.id, { isActive: false }),
      ).rejects.toMatchObject({
        status: 404,
        code: 'NOT_FOUND',
        message: 'User not found',
      });
    });
  });
});
