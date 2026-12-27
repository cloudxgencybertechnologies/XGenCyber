import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { z, ErrorCodes } from '@site/shared';
import {
  apiFetch,
  getCachedCsrfToken,
  setCachedCsrfToken,
  clearCachedCsrfToken,
  ApiError,
  getCsrfToken,
} from '../api/client.js';

describe('Admin API Client: CSRF Token Handling', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearCachedCsrfToken();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('CSRF Token Handling & Lazy Fetch', () => {
    it('fetches CSRF token lazily on mutating request when not cached', async () => {
      const mockFetch = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/v1/admin/auth/csrf') {
          return Promise.resolve(
            new Response(JSON.stringify({ csrfToken: 'new-token-123' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      });
      globalThis.fetch = mockFetch;

      expect(getCachedCsrfToken()).toBeNull();

      const res = await apiFetch('/api/v1/admin/action', z.object({ success: z.boolean() }), {
        method: 'POST',
        body: { action: 'do' },
      });

      expect(mockFetch).toHaveBeenCalledTimes(2);
      const call0 = mockFetch.mock.calls[0] as [string, RequestInit];
      const call1 = mockFetch.mock.calls[1] as [string, RequestInit];
      expect(call0[0]).toBe('/api/v1/admin/auth/csrf');
      expect(call1[0]).toBe('/api/v1/admin/action');
      expect((call1[1].headers as Record<string, string>)['X-CSRF-Token']).toBe('new-token-123');
      expect(getCachedCsrfToken()).toBe('new-token-123');
      expect(res.data.success).toBe(true);
    });

    it('reuses cached CSRF token on subsequent mutating requests', async () => {
      setCachedCsrfToken('already-cached-token');

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ done: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      await apiFetch('/api/v1/admin/action', z.object({ done: z.boolean() }), {
        method: 'PUT',
        body: {},
      });

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const call0 = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call0[0]).toBe('/api/v1/admin/action');
      expect((call0[1].headers as Record<string, string>)['X-CSRF-Token']).toBe('already-cached-token');
    });

    it('on 403 CSRF_INVALID refetches token once and retries the request once', async () => {
      setCachedCsrfToken('stale-token');
      let attempt = 0;

      const mockFetch = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/v1/admin/auth/csrf') {
          return Promise.resolve(
            new Response(JSON.stringify({ csrfToken: 'fresh-token-456' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        if (url === '/api/v1/admin/mutate') {
          attempt++;
          if (attempt === 1) {
            return Promise.resolve(
              new Response(
                JSON.stringify({
                  error: { code: ErrorCodes.CSRF_INVALID, message: 'Invalid or missing CSRF token' },
                }),
                {
                  status: 403,
                  headers: { 'Content-Type': 'application/json' },
                },
              ),
            );
          }
          return Promise.resolve(
            new Response(JSON.stringify({ success: true, retryWorked: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        throw new Error(`Unexpected url: ${url}`);
      });
      globalThis.fetch = mockFetch;

      const res = await apiFetch(
        '/api/v1/admin/mutate',
        z.object({ success: z.boolean(), retryWorked: z.boolean() }),
        {
          method: 'POST',
          body: { key: 'value' },
        },
      );

      expect(mockFetch).toHaveBeenCalledTimes(3);
      const mutate0 = mockFetch.mock.calls[0] as [string, RequestInit];
      const csrfCall = mockFetch.mock.calls[1] as [string, RequestInit];
      const mutateRetry = mockFetch.mock.calls[2] as [string, RequestInit];
      // Call 1: mutate with stale token -> 403
      expect(mutate0[0]).toBe('/api/v1/admin/mutate');
      expect((mutate0[1].headers as Record<string, string>)['X-CSRF-Token']).toBe('stale-token');
      // Call 2: refetch csrf
      expect(csrfCall[0]).toBe('/api/v1/admin/auth/csrf');
      // Call 3: retry mutate with fresh token -> 200
      expect(mutateRetry[0]).toBe('/api/v1/admin/mutate');
      expect((mutateRetry[1].headers as Record<string, string>)['X-CSRF-Token']).toBe('fresh-token-456');

      expect(getCachedCsrfToken()).toBe('fresh-token-456');
      expect(res.data.retryWorked).toBe(true);
    });

    it('throws ApiError if retry on 403 CSRF_INVALID fails again (no infinite loop)', async () => {
      setCachedCsrfToken('stale-token');

      const mockFetch = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/v1/admin/auth/csrf') {
          return Promise.resolve(
            new Response(JSON.stringify({ csrfToken: 'still-bad-token' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: ErrorCodes.CSRF_INVALID, message: 'Invalid CSRF token' },
            }),
            {
              status: 403,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      });
      globalThis.fetch = mockFetch;

      await expect(
        apiFetch('/api/v1/admin/mutate', z.object({ success: z.boolean() }), {
          method: 'POST',
        }),
      ).rejects.toThrow(ApiError);

      // Mutate 1 -> Refetch -> Mutate 2 (retry) -> Throws (Max 3 calls, no loop)
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it('throws typed ApiError when CSRF fetch fails with server error', async () => {
      clearCachedCsrfToken();
      const mockFetch = vi.fn().mockImplementation((url: string) => {
        if (url === '/api/v1/admin/auth/csrf') {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: { code: ErrorCodes.FORBIDDEN, message: 'Not authorized for CSRF' },
              }),
              {
                status: 403,
                headers: { 'Content-Type': 'application/json' },
              },
            ),
          );
        }
        return Promise.resolve(new Response('ok'));
      });
      globalThis.fetch = mockFetch;

      let caught: ApiError | null = null;
      try {
        await getCsrfToken();
      } catch (err) {
        caught = err as ApiError;
      }

      expect(caught).toBeInstanceOf(ApiError);
      expect(caught?.status).toBe(403);
      expect(caught?.code).toBe(ErrorCodes.FORBIDDEN);
      expect(caught?.message).toBe('Not authorized for CSRF');
    });
  });

});
