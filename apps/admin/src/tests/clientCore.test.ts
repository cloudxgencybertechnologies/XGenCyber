import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { z, ErrorCodes } from '@site/shared';
import {
  apiFetch,
  formatIfMatch,
  parseETag,
  setCachedCsrfToken,
  ApiError,
  parseErrorBody,
  getDashboard,
} from '../api/client.js';

describe('Admin API Client: Core & Helpers', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('formatIfMatch and parseETag helpers', () => {
    it('formats numeric revision as quoted string', () => {
      expect(formatIfMatch(0)).toBe('"0"');
      expect(formatIfMatch(5)).toBe('"5"');
      expect(formatIfMatch(42)).toBe('"42"');
    });

    it('parses valid ETags (quoted and weak)', () => {
      expect(parseETag('"0"')).toBe(0);
      expect(parseETag('"15"')).toBe(15);
      expect(parseETag('W/"15"')).toBe(15);
      expect(parseETag('15')).toBe(15);
    });

    it('returns null for missing, empty, or non-numeric ETags', () => {
      expect(parseETag(null)).toBeNull();
      expect(parseETag(undefined)).toBeNull();
      expect(parseETag('')).toBeNull();
      expect(parseETag('"abc"')).toBeNull();
    });
  });

  describe('Credentials, Headers and Relative URLs', () => {
    it('passes credentials: "include" and relative url to fetch', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ status: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      await apiFetch('/api/v1/test', z.object({ status: z.string() }));

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const firstCall = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(firstCall[0]).toBe('/api/v1/test');
      expect(firstCall[1].credentials).toBe('include');
      expect((firstCall[1].headers as Record<string, string>)['Accept']).toBe('application/json');
    });

    it('sets Content-Type: application/json when body is provided', async () => {
      setCachedCsrfToken('mock-csrf');
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ created: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      await apiFetch('/api/v1/test', z.object({ created: z.boolean() }), {
        method: 'POST',
        body: { foo: 'bar' },
      });

      const bodyCall = mockFetch.mock.calls[0] as [string, RequestInit];
      expect((bodyCall[1].headers as Record<string, string>)['Content-Type']).toBe('application/json');
      expect(bodyCall[1].body).toBe(JSON.stringify({ foo: 'bar' }));
    });

    it('reads ETag header from response and parses integer revision', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ id: '123' }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            ETag: '"7"',
          },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await apiFetch('/api/v1/services/123', z.object({ id: z.string() }));
      expect(res.etag).toBe(7);
      expect(res.data.id).toBe('123');
    });
  });


  describe('Error Mapping & Retry-After', () => {
    it('parses Retry-After header into retryAfterSeconds on ApiError for 429', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: ErrorCodes.RATE_LIMITED, message: 'Rate limit exceeded' },
          }),
          {
            status: 429,
            headers: {
              'Content-Type': 'application/json',
              'Retry-After': '60',
            },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      let caught: ApiError | null = null;
      try {
        await apiFetch('/api/v1/admin/leads/export', z.object({}));
      } catch (err) {
        caught = err as ApiError;
      }

      expect(caught).toBeInstanceOf(ApiError);
      expect(caught?.status).toBe(429);
      expect(caught?.code).toBe(ErrorCodes.RATE_LIMITED);
      expect(caught?.retryAfterSeconds).toBe(60);
    });

    it('hardens error parsing when response contains non-object body or primitive error', async () => {
      // 1. Non-object parsed JSON (array)
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(['array', 'error']), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      let err1: ApiError | null = null;
      try {
        await apiFetch('/api/v1/admin/test', z.object({}));
      } catch (err) {
        err1 = err as ApiError;
      }
      expect(err1).toBeInstanceOf(ApiError);
      expect(err1?.status).toBe(400);
      expect(err1?.details).toBeUndefined();

      // 2. Object with non-object error property
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: 'primitive error string' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      let err2: ApiError | null = null;
      try {
        await apiFetch('/api/v1/admin/test', z.object({}));
      } catch (err) {
        err2 = err as ApiError;
      }
      expect(err2).toBeInstanceOf(ApiError);
      expect(err2?.status).toBe(400);
      expect(err2?.details).toBeUndefined();
    });

    it('parseErrorBody returns {} for non-object results, primitives, arrays, or invalid error fields', async () => {
      expect(await parseErrorBody(new Response('plain string'))).toEqual({});
      expect(await parseErrorBody(new Response(JSON.stringify('json string')))).toEqual({});
      expect(await parseErrorBody(new Response(JSON.stringify(12345)))).toEqual({});
      expect(await parseErrorBody(new Response(JSON.stringify(null)))).toEqual({});
      expect(await parseErrorBody(new Response(JSON.stringify(['array'])))).toEqual({});
      expect(await parseErrorBody(new Response(JSON.stringify({ error: 'string error' })))).toEqual({});
      expect(await parseErrorBody(new Response(JSON.stringify({ error: ['array error'] })))).toEqual({});
    });

    it('throws ApiError if server response fails client schema validation', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ unexpectedField: 'wrong' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      await expect(
        apiFetch('/api/v1/admin/me', z.strictObject({ id: z.string(), email: z.string() })),
      ).rejects.toThrow('Server response failed client schema validation');
    });

    it('dev-only guard logs console.warn with endpoint and Zod issue paths without response body values', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ secretToken: 'super-sensitive-12345' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      await expect(
        apiFetch('/api/v1/admin/test-schema', z.strictObject({ id: z.string() })),
      ).rejects.toThrow('Server response failed client schema validation');

      expect(warnSpy).toHaveBeenCalledWith(
        '[apiFetch] Schema validation failed for /api/v1/admin/test-schema:',
        expect.arrayContaining(['secretToken', 'id']),
      );

      // Verify no response body values leaked into the console.warn arguments
      const warnedArgs = JSON.stringify(warnSpy.mock.calls);
      expect(warnedArgs).not.toContain('super-sensitive-12345');
      warnSpy.mockRestore();
    });
  });


    it('apiFetch propagates AbortSignal to fetch options', async () => {
      const controller = new AbortController();
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              newLeads: 0,
              leadsLast30Days: 0,
              servicesByStatus: { published: 0, draft: 0 },
              recentAudit: [],
            },
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      await getDashboard(controller.signal);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[1].signal).toBe(controller.signal);
    });
});

