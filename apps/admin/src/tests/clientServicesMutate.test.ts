import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  reorderServices,
  createService,
  updateService,
  setCachedCsrfToken,
} from '../api/client.js';

describe('Admin API Client: Services Mutations', () => {
  const originalFetch = globalThis.fetch;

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

    it('reorderServices sends PATCH /reorder with validated request array and returns success', async () => {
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

      const items = [
        { id: '64f1a2b3c4d5e6f7a8b9c0d1', order: 1 },
        { id: '64f1a2b3c4d5e6f7a8b9c0d2', order: 2, group: '64f1a2b3c4d5e6f7a8b9c0d3' },
      ];

      const res = await reorderServices(items);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/services/reorder');
      expect(call[1].method).toBe('PATCH');
      expect(JSON.parse(call[1].body as string)).toEqual(items);
      expect(res.success).toBe(true);
    });

    it('createService sends POST with validated CreateService body and returns created service with revision and ETag', async () => {
      setCachedCsrfToken('test-csrf-token');
      const createBody = {
        title: 'Penetration Testing',
        slug: 'penetration-testing',
        category: 'security' as const,
        group: '64f1a2b3c4d5e6f7a8b9c0d2',
        summary: 'A comprehensive security evaluation of your applications and networks.',
        overview: ['First paragraph of detailed overview.'],
        audience: [{ title: 'CTOs', text: 'Leaders needing assurance' }],
        deliverables: ['Detailed executive findings report'],
        processSteps: [{ title: 'Scoping', text: 'Define the boundary and targets' }],
        standards: ['NIST SP 800-115'],
        faqs: [{ question: 'How long does it take?', answer: 'Typically 1-2 weeks.' }],
        iconKey: 'shield-check' as const,
        relatedServices: ['64f1a2b3c4d5e6f7a8b9c0d3'],
        order: 1,
        seo: { title: 'Penetration Testing Services', description: 'Expert penetration testing services.' },
      };

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ data: { ...mockServiceDetail, revision: 0, status: 'draft' } }),
          {
            status: 201,
            headers: {
              'Content-Type': 'application/json',
              ETag: '"0"',
            },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await createService(createBody);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/services');
      expect(call[1].method).toBe('POST');
      expect(JSON.parse(call[1].body as string)).toEqual(createBody);
      expect(res.etag).toBe(0);
      expect(res.revision).toBe(0);
      expect(res.data.status).toBe('draft');
    });

    it('createService rejects invalid body on client before network call', async () => {
      const mockFetch = vi.fn();
      globalThis.fetch = mockFetch;

      await expect(
        createService({
          title: 'AB',
          slug: 'invalid slug!',
          category: 'security' as const,
          group: 'invalid-id',
          summary: 'too short',
          overview: [],
          audience: [],
          deliverables: [],
          processSteps: [],
          standards: [],
          faqs: [],
          iconKey: 'shield-check' as const,
          relatedServices: [],
          order: 0,
        }),
      ).rejects.toThrow();
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('updateService sends PATCH with If-Match header and UpdateService body and returns updated service with revision and ETag', async () => {
      setCachedCsrfToken('test-csrf-token');
      const updateBody = {
        title: 'Advanced Penetration Testing',
        summary: 'Updated comprehensive security evaluation of your cloud networks.',
        overview: ['Updated paragraph of detailed overview.'],
      };

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ data: { ...mockServiceDetail, title: 'Advanced Penetration Testing', revision: 4 } }),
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

      const res = await updateService('64f1a2b3c4d5e6f7a8b9c0d1', 3, updateBody);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/services/64f1a2b3c4d5e6f7a8b9c0d1');
      expect(call[1].method).toBe('PATCH');
      expect((call[1].headers as Record<string, string>)['If-Match']).toBe('"3"');
      expect(JSON.parse(call[1].body as string)).toEqual(updateBody);
      expect(res.etag).toBe(4);
      expect(res.revision).toBe(4);
      expect(res.data.title).toBe('Advanced Penetration Testing');
    });

    it('updateService rejects invalid body on client before network call', async () => {
      const mockFetch = vi.fn();
      globalThis.fetch = mockFetch;

      await expect(
        updateService('64f1a2b3c4d5e6f7a8b9c0d1', 3, {
          title: 'AB',
        }),
      ).rejects.toThrow();
      expect(mockFetch).not.toHaveBeenCalled();
    });

});
