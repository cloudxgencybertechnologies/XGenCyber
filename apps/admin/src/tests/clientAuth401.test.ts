import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { z, ErrorCodes } from '@site/shared';
import {
  apiFetch,
  clearCachedCsrfToken,
  setOnUnauthenticated,
  ApiError,
  login,
  getMe,
} from '../api/client.js';

describe('Admin API Client: 401 Handling & onUnauthenticated', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearCachedCsrfToken();
    setOnUnauthenticated(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('401 Handling & onUnauthenticated Callback', () => {
    it('calls registered onUnauthenticated handler exactly once and throws ApiError', async () => {
      const handler = vi.fn();
      setOnUnauthenticated(handler);

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: ErrorCodes.UNAUTHENTICATED, message: 'Authentication required' },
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
        await apiFetch('/api/v1/admin/protected', z.object({}));
      } catch (err) {
        caughtErr = err as ApiError;
      }

      expect(caughtErr).toBeInstanceOf(ApiError);
      expect(caughtErr?.status).toBe(401);
      expect(caughtErr?.code).toBe(ErrorCodes.UNAUTHENTICATED);
      expect(handler).toHaveBeenCalledTimes(1);
    });

    it('does not trigger onUnauthenticated handler recursively in parallel bursts', async () => {
      const handler = vi.fn();
      setOnUnauthenticated(handler);

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: ErrorCodes.UNAUTHENTICATED, message: 'Authentication required' },
          }),
          {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      await Promise.allSettled([
        apiFetch('/api/v1/admin/a', z.object({})),
        apiFetch('/api/v1/admin/b', z.object({})),
        apiFetch('/api/v1/admin/c', z.object({})),
      ]);

      expect(handler).toHaveBeenCalledTimes(1);
    });

    it('does not trigger onUnauthenticated on 401 from credential endpoints (/login, /mfa/verify, etc.)', async () => {
      const handler = vi.fn();
      setOnUnauthenticated(handler);

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: ErrorCodes.INVALID_CREDENTIALS, message: 'Invalid email or password' },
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
        await login({ email: 'admin@example.com', password: 'WrongPassword123!' });
      } catch (err) {
        caughtErr = err as ApiError;
      }

      expect(caughtErr).toBeInstanceOf(ApiError);
      expect(caughtErr?.status).toBe(401);
      expect(caughtErr?.code).toBe(ErrorCodes.INVALID_CREDENTIALS);
      expect(caughtErr?.message).toBe('Invalid email or password');
      expect(handler).not.toHaveBeenCalled();
    });

    it('triggers onUnauthenticated on 401 from GET /me or other endpoints', async () => {
      const handler = vi.fn();
      setOnUnauthenticated(handler);

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: ErrorCodes.UNAUTHENTICATED, message: 'Session expired' },
          }),
          {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      await expect(getMe()).rejects.toThrow(ApiError);
      expect(handler).toHaveBeenCalledTimes(1);
    });
  });

});
