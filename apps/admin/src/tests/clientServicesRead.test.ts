import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ErrorCodes } from '@site/shared';
import {
  listServices,
  getService,
  publishService,
  unpublishService,
  deleteService,
  setCachedCsrfToken,
  ApiError,
  parseValidationErrors,
} from '../api/client.js';

describe('Admin API Client: Services Read & Lifecycle', () => {
  const originalFetch = globalThis.fetch;

    const mockServiceListItem = {
      id: '64f1a2b3c4d5e6f7a8b9c0d1',
      title: 'Penetration Testing',
      slug: 'penetration-testing',
      category: 'security',
      group: '64f1a2b3c4d5e6f7a8b9c0d2',
      order: 1,
      status: 'published',
      publishedAt: '2026-01-01T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
      revision: 2,
    };

    const mockServiceDetail = {
      id: '64f1a2b3c4d5e6f7a8b9c0d1',
      category: 'security',
      title: 'Penetration Testing',
      slug: 'penetration-testing',
      group: '64f1a2b3c4d5e6f7a8b9c0d2',
      summary: 'A comprehensive security evaluation of your applications and networks.',
      overview: ['First paragraph of detailed overview.'],
      audience: [{ title: 'CTOs', text: 'Leaders needing assurance' }],
      deliverables: ['Detailed executive findings report'],
      processSteps: [{ title: 'Scoping', text: 'Define the boundary and targets' }],
      standards: ['NIST SP 800-115'],
      faqs: [{ question: 'How long does it take?', answer: 'Typically 1-2 weeks.' }],
      iconKey: 'shield-check',
      relatedServices: ['64f1a2b3c4d5e6f7a8b9c0d3'],
      order: 1,
      seo: { title: 'Penetration Testing Services', description: 'Expert penetration testing services.' },
      status: 'published',
      revision: 3,
      publishedAt: '2026-01-01T00:00:00.000Z',
      createdBy: '64f1a2b3c4d5e6f7a8b9c000',
      updatedBy: '64f1a2b3c4d5e6f7a8b9c000',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    };


  beforeEach(() => {
    setCachedCsrfToken(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

    it('listServices serializes query params and validates real response body', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: [mockServiceListItem],
            meta: { total: 1, page: 1, limit: 200 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await listServices({
        category: 'security',
        status: 'published',
        q: 'pen',
        page: 1,
        limit: 50,
      });

      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toContain('/api/v1/admin/services?');
      expect(call[0]).toContain('category=security');
      expect(call[0]).toContain('status=published');
      expect(call[0]).toContain('q=pen');
      expect(call[0]).toContain('page=1');
      expect(call[0]).toContain('limit=50');

      expect(res.data).toHaveLength(1);
      expect(res.data[0]?.title).toBe('Penetration Testing');
      expect(res.meta.total).toBe(1);
    });

    it('getService fetches by ID and returns data with parsed ETag revision', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ data: mockServiceDetail }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ETag: '"3"',
            },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await getService('64f1a2b3c4d5e6f7a8b9c0d1');
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/services/64f1a2b3c4d5e6f7a8b9c0d1');
      expect(res.etag).toBe(3);
      expect(res.data.id).toBe('64f1a2b3c4d5e6f7a8b9c0d1');
      expect(res.data.revision).toBe(3);
    });

    it('publishService sends If-Match with formatted revision and returns updated service with ETag', async () => {
      setCachedCsrfToken('test-csrf-token');
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ data: { ...mockServiceDetail, revision: 4 } }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ETag: '"4"',
            },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await publishService('64f1a2b3c4d5e6f7a8b9c0d1', 3);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/services/64f1a2b3c4d5e6f7a8b9c0d1/publish');
      expect(call[1].method).toBe('POST');
      expect((call[1].headers as Record<string, string>)['If-Match']).toBe('"3"');
      expect(res.etag).toBe(4);
      expect(res.revision).toBe(4);
      expect(res.data.status).toBe('published');
    });

    it('publishService rejects with 400 and parses real readiness failure error shape', async () => {
      setCachedCsrfToken('test-csrf-token');
      const realErrorBody = {
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Service content is not ready for publishing',
          details: {
            _errors: [],
            summary: { _errors: ['String must contain at least 20 character(s)'] },
            overview: { _errors: ['Publishing requires at least one overview paragraph'] },
          },
        },
      };

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realErrorBody), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      let caught: ApiError | null = null;
      try {
        await publishService('64f1a2b3c4d5e6f7a8b9c0d1', 3);
      } catch (err) {
        caught = err as ApiError;
      }

      expect(caught).toBeInstanceOf(ApiError);
      expect(caught?.status).toBe(400);
      expect(caught?.code).toBe(ErrorCodes.VALIDATION_ERROR);
      expect(caught?.message).toBe('Service content is not ready for publishing');
      expect(parseValidationErrors(caught?.details)).toEqual([
        'summary: String must contain at least 20 character(s)',
        'overview: Publishing requires at least one overview paragraph',
      ]);
    });


    it('unpublishService sends If-Match with formatted revision and returns draft service with ETag', async () => {
      setCachedCsrfToken('test-csrf-token');
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ data: { ...mockServiceDetail, status: 'draft', revision: 5 } }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ETag: '"5"',
            },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await unpublishService('64f1a2b3c4d5e6f7a8b9c0d1', 4);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/services/64f1a2b3c4d5e6f7a8b9c0d1/unpublish');
      expect(call[1].method).toBe('POST');
      expect((call[1].headers as Record<string, string>)['If-Match']).toBe('"4"');
      expect(res.etag).toBe(5);
      expect(res.revision).toBe(5);
      expect(res.data.status).toBe('draft');
    });

    it('deleteService sends DELETE with If-Match header and returns success', async () => {
      setCachedCsrfToken('test-csrf-token');
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ success: true }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await deleteService('64f1a2b3c4d5e6f7a8b9c0d1', 2);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/services/64f1a2b3c4d5e6f7a8b9c0d1');
      expect(call[1].method).toBe('DELETE');
      expect((call[1].headers as Record<string, string>)['If-Match']).toBe('"2"');
      expect(res.success).toBe(true);
    });

});
