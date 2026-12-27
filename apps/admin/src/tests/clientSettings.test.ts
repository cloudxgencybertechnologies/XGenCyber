import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getSetting,
  updateSetting,
  SettingItemSchema,
  SettingDetailResponseSchema,
  setCachedCsrfToken,
} from '../api/client.js';

describe('Admin API Client: Settings', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setCachedCsrfToken(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

    it('SettingItemSchema strict validation rejects unexpected fields', () => {
      const validBody = {
        key: 'site.contact',
        value: { email: 'test@example.com' },
        revision: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      expect(() => SettingItemSchema.parse(validBody)).not.toThrow();

      const invalidExtraKey = {
        ...validBody,
        extraProperty: 'should-fail-strict',
      };
      expect(() => SettingItemSchema.parse(invalidExtraKey)).toThrow();

      expect(() =>
        SettingDetailResponseSchema.parse({
          data: validBody,
        }),
      ).not.toThrow();
      expect(() =>
        SettingDetailResponseSchema.parse({
          data: validBody,
          extraWrapperKey: 'fail',
        }),
      ).toThrow();
    });

    it('getSetting contract: parses real existing 200 response with ETag', async () => {
      const realExistingBody = {
        data: {
          key: 'site.contact',
          value: {
            email: 'contact@example.com',
            phone: '+1-555-0100',
            address: '123 Cyber Way\nSuite 400',
            hours: 'Mon-Fri 9am-5pm EST',
            responseTime: 'Within 2 hours',
          },
          revision: 1,
          createdAt: '2026-10-15T00:00:00.000Z',
          updatedAt: '2026-10-15T01:00:00.000Z',
        },
      };

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realExistingBody), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            ETag: '"1"',
          },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await getSetting('site.contact');
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/v1/admin/settings/site.contact',
        expect.objectContaining({ method: 'GET' }),
      );
      expect(res.status).toBe('found');
      if (res.status === 'found') {
        expect(res.etag).toBe(1);
        expect(res.data.key).toBe('site.contact');
        expect(res.data.revision).toBe(1);
        expect(res.data.corrupted).toBeUndefined();
        expect(res.data.value).toEqual(realExistingBody.data.value);
      }
    });

    it('getSetting contract: treats real 404 response as missing status', async () => {
      const realNotFoundBody = {
        error: {
          code: 'NOT_FOUND',
          message: 'Setting not found',
        },
      };

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realNotFoundBody), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await getSetting('site.contact');
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/v1/admin/settings/site.contact',
        expect.objectContaining({ method: 'GET' }),
      );
      expect(res.status).toBe('missing');
      expect(res.data).toBeNull();
      expect(res.etag).toBeNull();
    });

    it('getSetting contract: parses real corrupted 200 response with corrupted flag', async () => {
      const realCorruptedBody = {
        data: {
          key: 'site.contact',
          value: { invalidProperty: 'corrupted-data' },
          revision: 2,
          corrupted: true,
        },
      };

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realCorruptedBody), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            ETag: '"2"',
          },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await getSetting('site.contact');
      expect(res.status).toBe('found');
      if (res.status === 'found') {
        expect(res.etag).toBe(2);
        expect(res.data.key).toBe('site.contact');
        expect(res.data.revision).toBe(2);
        expect(res.data.corrupted).toBe(true);
        expect(res.data.value).toEqual({ invalidProperty: 'corrupted-data' });
      }
    });

    it('updateSetting contract: create path sends PUT without If-Match and parses 201 response', async () => {
      setCachedCsrfToken('test-csrf-token');
      const createPayload = { email: 'contact@example.com' };
      const realCreatedBody = {
        data: {
          key: 'site.contact',
          value: createPayload,
          revision: 0,
          createdAt: '2026-10-15T02:00:00.000Z',
          updatedAt: '2026-10-15T02:00:00.000Z',
        },
      };

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realCreatedBody), {
          status: 201,
          headers: {
            'Content-Type': 'application/json',
            ETag: '"0"',
          },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await updateSetting('site.contact', createPayload);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/settings/site.contact');
      expect(call[1].method).toBe('PUT');
      expect((call[1].headers as Record<string, string>)['If-Match']).toBeUndefined();
      expect(JSON.parse(call[1].body as string)).toEqual(createPayload);
      expect(res.etag).toBe(0);
      expect(res.revision).toBe(0);
      expect(res.data.key).toBe('site.contact');
    });

    it('updateSetting contract: update path sends PUT with quoted If-Match header and parses 200 response', async () => {
      setCachedCsrfToken('test-csrf-token');
      const updatePayload = { email: 'updated@example.com' };
      const realUpdatedBody = {
        data: {
          key: 'site.contact',
          value: updatePayload,
          revision: 1,
          createdAt: '2026-10-15T02:00:00.000Z',
          updatedAt: '2026-10-15T03:00:00.000Z',
        },
      };

      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(realUpdatedBody), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            ETag: '"1"',
          },
        }),
      );
      globalThis.fetch = mockFetch;

      const res = await updateSetting('site.contact', updatePayload, 0);
      const call = mockFetch.mock.calls[0] as [string, RequestInit];
      expect(call[0]).toBe('/api/v1/admin/settings/site.contact');
      expect(call[1].method).toBe('PUT');
      expect((call[1].headers as Record<string, string>)['If-Match']).toBe('"0"');
      expect(JSON.parse(call[1].body as string)).toEqual(updatePayload);
      expect(res.etag).toBe(1);
      expect(res.revision).toBe(1);
      expect(res.data.key).toBe('site.contact');
    });
});

