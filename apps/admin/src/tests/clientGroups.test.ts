import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  listGroups,
  createGroup,
  updateGroup,
  deleteGroup,
  setCachedCsrfToken,
  mapValidationErrorsToFields,
} from '../api/client.js';

describe('Admin API Client: Groups & Validation Mapping', () => {
  const originalFetch = globalThis.fetch;

    const mockGroup = {
      id: '64f1a2b3c4d5e6f7a8b9c0d2',
      name: 'Security Assessments',
      slug: 'security-assessments',
      category: 'security',
      order: 1,
      revision: 1,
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

    it('mapValidationErrorsToFields parses deeply nested Zod format() details into field paths and unmapped errors', () => {
      const realDetails = {
        _errors: ['Root level error'],
        title: { _errors: ['String must contain at least 3 character(s)'] },
        slug: { _errors: ['Must be a valid kebab-case slug'] },
        overview: {
          _errors: [],
          '0': { _errors: ['Overview paragraph 1 cannot be empty'] },
        },
        audience: {
          _errors: [],
          '2': {
            _errors: [],
            title: { _errors: ['Title must contain at least 1 character(s)'] },
          },
        },
        seo: {
          _errors: [],
          description: { _errors: ['Description too long'] },
        },
      };

      const result = mapValidationErrorsToFields(realDetails);
      expect(result.fieldErrors).toEqual({
        title: 'String must contain at least 3 character(s)',
        slug: 'Must be a valid kebab-case slug',
        'overview.0': 'Overview paragraph 1 cannot be empty',
        'audience.2.title': 'Title must contain at least 1 character(s)',
        'seo.description': 'Description too long',
      });
      expect(result.unmappedErrors).toEqual(['Root level error']);
    });


    it('listGroups fetches all groups and parses real response body', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: [mockGroup],
            meta: { total: 1 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await listGroups();
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/groups');
      expect(res.data).toHaveLength(1);
      expect(res.data[0]?.name).toBe('Security Assessments');
      expect(res.meta.total).toBe(1);
    });

    it('createGroup sends POST /admin/groups and returns created group with revision', async () => {
      setCachedCsrfToken('test-csrf-token');
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ data: { ...mockGroup, revision: 0 } }),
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

      const payload = {
        name: 'Cloud Security',
        slug: 'cloud-security',
        category: 'security' as const,
        order: 0,
      };

      const res = await createGroup(payload);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/groups');
      expect(call[1].method).toBe('POST');
      expect(JSON.parse(call[1].body as string)).toEqual(payload);
      expect(res.etag).toBe(0);
      expect(res.revision).toBe(0);
      expect(res.data.name).toBe('Security Assessments');
    });

    it('updateGroup sends PATCH /admin/groups/:id with If-Match and returns updated group with revision', async () => {
      setCachedCsrfToken('test-csrf-token');
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ data: { ...mockGroup, name: 'Renamed Assessments', revision: 2 } }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ETag: '"2"',
            },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      const res = await updateGroup('64f1a2b3c4d5e6f7a8b9c0d2', 1, {
        name: 'Renamed Assessments',
      });
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/groups/64f1a2b3c4d5e6f7a8b9c0d2');
      expect(call[1].method).toBe('PATCH');
      expect((call[1].headers as Record<string, string>)['If-Match']).toBe('"1"');
      expect(res.etag).toBe(2);
      expect(res.revision).toBe(2);
      expect(res.data.name).toBe('Renamed Assessments');
    });

    it('deleteGroup sends DELETE /admin/groups/:id with If-Match and returns success', async () => {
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

      const res = await deleteGroup('64f1a2b3c4d5e6f7a8b9c0d2', 0);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/groups/64f1a2b3c4d5e6f7a8b9c0d2');
      expect(call[1].method).toBe('DELETE');
      expect((call[1].headers as Record<string, string>)['If-Match']).toBe('"0"');
      expect(res.success).toBe(true);
    });

});
