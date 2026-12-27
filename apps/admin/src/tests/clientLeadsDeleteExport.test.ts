import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  deleteLead,
  exportLeadsCsv,
} from '../api/leads.js';
import {
  ApiError,
  setCachedCsrfToken,
  setOnUnauthenticated,
} from '../api/core.js';
import { ErrorCodes } from '@site/shared';

describe('clientLeadsDeleteExport (ITEM B)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setCachedCsrfToken('mock-csrf-token');
    setOnUnauthenticated(null);
  });

  describe('deleteLead', () => {
    it('sends DELETE request with quoted If-Match header and returns success', async () => {
      let capturedUrl = '';
      let capturedMethod = '';
      let capturedHeaders: Record<string, string> = {};

      globalThis.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        capturedUrl = url;
        capturedMethod = init?.method ?? 'GET';
        capturedHeaders = (init?.headers as Record<string, string>) ?? {};
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

      const result = await deleteLead('507f1f77bcf86cd799439011', 4);

      expect(capturedUrl).toBe('/api/v1/admin/leads/507f1f77bcf86cd799439011');
      expect(capturedMethod).toBe('DELETE');
      expect(capturedHeaders['If-Match']).toBe('"4"');
      expect(capturedHeaders['X-CSRF-Token']).toBe('mock-csrf-token');
      expect(result).toEqual({ success: true });
    });

    it('handles 409 conflict error when revision mismatches', async () => {
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        return new Response(
          JSON.stringify({
            error: {
              code: ErrorCodes.CONFLICT,
              message: 'Document revision mismatch',
            },
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        );
      });

      await expect(deleteLead('507f1f77bcf86cd799439011', 2)).rejects.toThrow(ApiError);
    });

    it('handles 404 not found error', async () => {
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        return new Response(
          JSON.stringify({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Lead not found',
            },
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
        );
      });

      await expect(deleteLead('507f1f77bcf86cd799439011', 1)).rejects.toThrow(ApiError);
    });

    it('handles 428 precondition required error when If-Match missing or rejected', async () => {
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        return new Response(
          JSON.stringify({
            error: {
              code: ErrorCodes.PRECONDITION_REQUIRED,
              message: 'If-Match header is required',
            },
          }),
          { status: 428, headers: { 'Content-Type': 'application/json' } },
        );
      });

      try {
        await deleteLead('507f1f77bcf86cd799439011', 0);
        expect.unreachable('Should have thrown ApiError');
      } catch (err: unknown) {
        expect(err).toBeInstanceOf(ApiError);
        const apiErr = err as ApiError;
        expect(apiErr.status).toBe(428);
        expect(apiErr.code).toBe(ErrorCodes.PRECONDITION_REQUIRED);
      }
    });

    it('handles 400 validation error for invalid ID', async () => {
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        return new Response(
          JSON.stringify({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: 'Invalid lead ID',
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        );
      });

      await expect(deleteLead('invalid-id', 1)).rejects.toThrow(ApiError);
    });
  });

  describe('exportLeadsCsv', () => {
    it('builds export URL with query filters and strips page and limit', async () => {
      let capturedUrl = '';
      let capturedInit: RequestInit | undefined;

      const csvData = '\uFEFFid,name,email\r\n507f1f77bcf86cd799439011,John,john@example.com\r\n';

      globalThis.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        capturedUrl = url;
        capturedInit = init;
        return new Response(new Blob([csvData], { type: 'text/csv' }), {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="leads-export.csv"',
          },
        });
      });

      const result = await exportLeadsCsv({
        status: 'new',
        interestCategory: 'security',
        q: 'urgent',
        from: new Date('2026-10-01T00:00:00.000Z'),
        to: new Date('2026-10-15T23:59:59.999Z'),
        page: 2 as unknown as number,
        limit: 50 as unknown as number,
      });

      expect(capturedUrl).toContain('/api/v1/admin/leads/export.csv?');
      expect(capturedUrl).toContain('status=new');
      expect(capturedUrl).toContain('interestCategory=security');
      expect(capturedUrl).toContain('q=urgent');
      expect(capturedUrl).toContain('from=2026-10-01T00%3A00%3A00.000Z');
      expect(capturedUrl).toContain('to=2026-10-15T23%3A59%3A59.999Z');
      expect(capturedUrl).not.toContain('page=');
      expect(capturedUrl).not.toContain('limit=');
      expect(capturedInit?.credentials).toBe('include');
      expect(result.filename).toBe('leads-export.csv');
      expect(result.blob).toBeInstanceOf(Blob);
    });

    it('handles 429 rate limit with Retry-After header and sets retryAfterSeconds', async () => {
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        return new Response(
          JSON.stringify({
            error: {
              code: ErrorCodes.RATE_LIMITED,
              message: 'Too many export requests from this IP. Please try again later.',
            },
          }),
          {
            status: 429,
            headers: {
              'Content-Type': 'application/json',
              'Retry-After': '120',
            },
          },
        );
      });

      try {
        await exportLeadsCsv();
        expect.unreachable('Should have thrown ApiError');
      } catch (err: unknown) {
        expect(err).toBeInstanceOf(ApiError);
        const apiErr = err as ApiError;
        expect(apiErr.status).toBe(429);
        expect(apiErr.code).toBe(ErrorCodes.RATE_LIMITED);
        expect(apiErr.retryAfterSeconds).toBe(120);
      }
    });

    it('handles 429 rate limit without Retry-After header', async () => {
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        return new Response(
          JSON.stringify({
            error: {
              code: ErrorCodes.RATE_LIMITED,
              message: 'Too many export requests.',
            },
          }),
          { status: 429, headers: { 'Content-Type': 'application/json' } },
        );
      });

      try {
        await exportLeadsCsv();
        expect.unreachable('Should have thrown ApiError');
      } catch (err: unknown) {
        expect(err).toBeInstanceOf(ApiError);
        const apiErr = err as ApiError;
        expect(apiErr.status).toBe(429);
        expect(apiErr.retryAfterSeconds).toBeUndefined();
      }
    });

    it('triggers unauthenticated handler on 401', async () => {
      const on401 = vi.fn();
      setOnUnauthenticated(on401);

      globalThis.fetch = vi.fn().mockImplementation(async () => {
        return new Response(
          JSON.stringify({
            error: {
              code: ErrorCodes.UNAUTHENTICATED,
              message: 'Authentication required',
            },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        );
      });

      await expect(exportLeadsCsv()).rejects.toThrow(ApiError);
      expect(on401).toHaveBeenCalledTimes(1);
    });

    it('handles 400 validation error', async () => {
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        return new Response(
          JSON.stringify({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: 'Invalid query parameters',
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        );
      });

      await expect(exportLeadsCsv()).rejects.toThrow(ApiError);
    });
  });
});
