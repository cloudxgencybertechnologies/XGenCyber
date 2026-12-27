import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  listLeads,
  getLead,
  updateLeadStatus,
  addLeadNote,
} from '../api/leads.js';
import type { AdminLeadListItem, AdminLeadDetail } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Admin Leads API Client Functions (ITEM B, D1)', () => {
  const originalFetch = globalThis.fetch;

  const realListItemPayload: AdminLeadListItem = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    createdAt: new Date('2026-10-15T12:00:00.000Z'),
    name: 'Jane Doe',
    email: 'jane@example.com',
    company: 'Acme Security',
    interestCategory: 'security',
    serviceTitleSnapshot: 'Cloud Security Audit',
    status: 'new',
    revision: 0,
    noteCount: 1,
  };

  const realDetailPayload: AdminLeadDetail = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    name: 'Jane Doe',
    email: 'jane@example.com',
    company: 'Acme Security',
    phone: '+1 555-0199',
    interestCategory: 'security',
    service: '64f1a2b3c4d5e6f7a8b9c0ee',
    serviceTitleSnapshot: 'Cloud Security Audit',
    message: 'We require a comprehensive pentest and architecture review.',
    consent: {
      accepted: true,
      at: new Date('2026-10-15T12:00:00.000Z'),
      policyVersion: 'v1.0',
    },
    status: 'new',
    notes: [
      {
        authorId: '64f1a2b3c4d5e6f7a8b9c0aa',
        text: 'Initial outreach sent via email.',
        at: new Date('2026-10-15T12:30:00.000Z'),
      },
    ],
    source: {
      page: '/services/cloud-security-audit',
    },
    expiresAt: new Date('2027-04-15T12:00:00.000Z'),
    createdAt: new Date('2026-10-15T12:00:00.000Z'),
    updatedAt: new Date('2026-10-15T12:00:00.000Z'),
    revision: 0,
  };

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('listLeads', () => {
    it('calls GET /api/v1/admin/leads with serialized filters', async () => {
      const mockResponse = {
        data: [
          {
            ...realListItemPayload,
            createdAt: '2026-10-15T12:00:00.000Z',
          },
        ],
        meta: { total: 1, page: 2, limit: 10 },
      };

      let requestedUrl = '';
      globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
        requestedUrl = url;
        return new Response(JSON.stringify(mockResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });

      const result = await listLeads({
        status: 'new',
        interestCategory: 'security',
        q: 'Jane',
        from: new Date('2026-10-01T00:00:00.000Z'),
        to: new Date('2026-10-31T00:00:00.000Z'),
        page: 2,
        limit: 10,
      });

      expect(requestedUrl).toContain('/api/v1/admin/leads?');
      expect(requestedUrl).toContain('status=new');
      expect(requestedUrl).toContain('interestCategory=security');
      expect(requestedUrl).toContain('q=Jane');
      expect(requestedUrl).toContain('page=2');
      expect(requestedUrl).toContain('limit=10');
      expect(result.data.length).toBe(1);
      expect(result.meta.total).toBe(1);
      expect(result.meta.page).toBe(2);
    });

    it('calls GET /api/v1/admin/leads without query string when no query provided', async () => {
      globalThis.fetch = vi.fn().mockImplementation(async () => {
        return new Response(
          JSON.stringify({
            data: [],
            meta: { total: 0, page: 1, limit: 20 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      });

      const result = await listLeads();
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/v1/admin/leads',
        expect.objectContaining({ method: 'GET' }),
      );
      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
    });
  });

  describe('getLead', () => {
    it('calls GET /api/v1/admin/leads/:id and parses ETag header', async () => {
      let requestedUrl = '';
      globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
        requestedUrl = url;
        return new Response(
          JSON.stringify({
            data: {
              ...realDetailPayload,
              createdAt: '2026-10-15T12:00:00.000Z',
              updatedAt: '2026-10-15T12:00:00.000Z',
              expiresAt: '2027-04-15T12:00:00.000Z',
              consent: {
                accepted: true,
                at: '2026-10-15T12:00:00.000Z',
                policyVersion: 'v1.0',
              },
              notes: [
                {
                  authorId: '64f1a2b3c4d5e6f7a8b9c0aa',
                  text: 'Initial outreach sent via email.',
                  at: '2026-10-15T12:30:00.000Z',
                },
              ],
            },
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ETag: '"3"',
            },
          },
        );
      });

      const result = await getLead('64f1a2b3c4d5e6f7a8b9c0d1');
      expect(requestedUrl).toBe('/api/v1/admin/leads/64f1a2b3c4d5e6f7a8b9c0d1');
      expect(result.data.name).toBe('Jane Doe');
      expect(result.etag).toBe(3);
      expect(result.revision).toBe(0);
    });
  });

  describe('updateLeadStatus', () => {
    it('sends PATCH with If-Match header and validates request body', async () => {
      let capturedHeaders: HeadersInit | undefined;
      let capturedBody = '';

      globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        capturedHeaders = init?.headers;
        capturedBody = String(init?.body);
        return new Response(
          JSON.stringify({
            data: {
              ...realDetailPayload,
              status: 'contacted',
              revision: 1,
              createdAt: '2026-10-15T12:00:00.000Z',
              updatedAt: '2026-10-15T12:05:00.000Z',
              expiresAt: '2027-04-15T12:00:00.000Z',
              consent: {
                accepted: true,
                at: '2026-10-15T12:00:00.000Z',
                policyVersion: 'v1.0',
              },
              notes: [],
            },
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ETag: '"1"',
            },
          },
        );
      });

      const result = await updateLeadStatus('64f1a2b3c4d5e6f7a8b9c0d1', 0, {
        status: 'contacted',
      });

      expect((capturedHeaders as Record<string, string>)['If-Match']).toBe('"0"');
      expect(JSON.parse(capturedBody)).toEqual({ status: 'contacted' });
      expect(result.data.status).toBe('contacted');
      expect(result.revision).toBe(1);
      expect(result.etag).toBe(1);
    });
  });

  describe('addLeadNote', () => {
    it('sends POST to /notes without If-Match header', async () => {
      let capturedHeaders: HeadersInit | undefined;
      let capturedBody = '';

      globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
        capturedHeaders = init?.headers;
        capturedBody = String(init?.body);
        return new Response(
          JSON.stringify({
            data: {
              ...realDetailPayload,
              notes: [
                ...realDetailPayload.notes.map((n) => ({
                  ...n,
                  at: '2026-10-15T12:30:00.000Z',
                })),
                {
                  authorId: '64f1a2b3c4d5e6f7a8b9c0bb',
                  text: 'Client requested a call on Monday.',
                  at: '2026-10-15T13:00:00.000Z',
                },
              ],
              createdAt: '2026-10-15T12:00:00.000Z',
              updatedAt: '2026-10-15T13:00:00.000Z',
              expiresAt: '2027-04-15T12:00:00.000Z',
              consent: {
                accepted: true,
                at: '2026-10-15T12:00:00.000Z',
                policyVersion: 'v1.0',
              },
            },
          }),
          {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              ETag: '"0"',
            },
          },
        );
      });

      const result = await addLeadNote('64f1a2b3c4d5e6f7a8b9c0d1', {
        text: 'Client requested a call on Monday.',
      });

      expect((capturedHeaders as Record<string, string>)['If-Match']).toBeUndefined();
      expect(JSON.parse(capturedBody)).toStrictEqual({
        text: 'Client requested a call on Monday.',
      });
      expect(Object.keys(JSON.parse(capturedBody))).toEqual(['text']);
      expect(result.data.notes.length).toBe(2);
      expect(result.revision).toBe(0);
    });
  });
});
