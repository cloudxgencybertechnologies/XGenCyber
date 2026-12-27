import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  listFaqs,
  createFaq,
  updateFaq,
  deleteFaq,
  ListFaqsResponseSchema,
  FaqDetailResponseSchema,
} from '../api/faqs.js';
import type { Faq, CreateFaq, UpdateFaq } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Admin FAQs API Client & Contracts (ITEM D, D1)', () => {
  const originalFetch = globalThis.fetch;

  // Real mapper body matching toAdminFaq in apps/api/src/lib/mappers.ts:362-374
  const realFaqPayload: Faq = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    question: 'What is red team testing?',
    answer: 'Red teaming simulates full adversary lifecycle attacks.',
    scope: 'home',
    order: 0,
    status: 'draft',
    revision: 0,
    createdAt: new Date('2026-10-15T12:00:00.000Z'),
    updatedAt: new Date('2026-10-15T12:00:00.000Z'),
  };

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('Contract Schema Strictness', () => {
    it('ListFaqsResponseSchema parses real mapper body and fails on extra keys', () => {
      const valid = { data: [realFaqPayload] };
      expect(ListFaqsResponseSchema.safeParse(valid).success).toBe(true);

      const extraTop = { ...valid, extraKey: 'bad' };
      expect(ListFaqsResponseSchema.safeParse(extraTop).success).toBe(false);

      const extraItem = { data: [{ ...realFaqPayload, rogueProperty: 123 }] };
      expect(ListFaqsResponseSchema.safeParse(extraItem).success).toBe(false);
    });

    it('FaqDetailResponseSchema parses real mapper body and fails on extra keys', () => {
      const valid = { data: realFaqPayload };
      expect(FaqDetailResponseSchema.safeParse(valid).success).toBe(true);

      const extraTop = { ...valid, extraKey: 'bad' };
      expect(FaqDetailResponseSchema.safeParse(extraTop).success).toBe(false);

      const extraNested = { data: { ...realFaqPayload, rogueProperty: 123 } };
      expect(FaqDetailResponseSchema.safeParse(extraNested).success).toBe(false);
    });
  });

  describe('listFaqs', () => {
    it('calls GET /api/v1/admin/faqs without query param when scope is omitted', async () => {
      let requestedUrl = '';
      const mockFetch = vi.fn().mockImplementation((url: string | URL) => {
        requestedUrl = String(url);
        return Promise.resolve(
          new Response(JSON.stringify({ data: [realFaqPayload] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      });
      globalThis.fetch = mockFetch;

      const res = await listFaqs();
      expect(requestedUrl).toBe('/api/v1/admin/faqs');
      expect(res.data).toHaveLength(1);
      expect(res.data[0]!.question).toBe('What is red team testing?');
    });

    it('calls GET /api/v1/admin/faqs?scope=company when scope is specified', async () => {
      let requestedUrl = '';
      const mockFetch = vi.fn().mockImplementation((url: string | URL) => {
        requestedUrl = String(url);
        return Promise.resolve(
          new Response(JSON.stringify({ data: [realFaqPayload] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      });
      globalThis.fetch = mockFetch;

      await listFaqs('company');
      expect(requestedUrl).toBe('/api/v1/admin/faqs?scope=company');
    });
  });

  describe('createFaq', () => {
    it('sends POST /api/v1/admin/faqs and returns 201 created data with revision', async () => {
      const createBody: CreateFaq = {
        question: 'How do you secure cloud infrastructure?',
        answer: 'We implement zero trust and IAM policy guardrails.',
        scope: 'company',
        order: 1,
        status: 'published',
      };

      let requestedMethod = '';
      let requestedBody: Record<string, unknown> | null = null;
      const mockFetch = vi.fn().mockImplementation((_url: string | URL, init?: RequestInit) => {
        requestedMethod = init?.method || '';
        requestedBody = JSON.parse(String(init?.body));
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                ...realFaqPayload,
                ...createBody,
                revision: 0,
              },
            }),
            {
              status: 201,
              headers: { 'Content-Type': 'application/json', ETag: '"0"' },
            },
          ),
        );
      });
      globalThis.fetch = mockFetch;

      const result = await createFaq(createBody);
      expect(requestedMethod).toBe('POST');
      expect(requestedBody).toEqual(createBody);
      expect(result.data.question).toBe(createBody.question);
      expect(result.revision).toBe(0);
      expect(result.etag).toBe(0);
    });

    it('rejects invalid create body before network call', async () => {
      const invalid = {
        question: '', // min 1
        answer: 'Valid answer',
        scope: 'home' as const,
      };
      await expect(createFaq(invalid as CreateFaq)).rejects.toThrow();
    });
  });

  describe('updateFaq', () => {
    it('sends PATCH with quoted If-Match header and returns 200 updated data', async () => {
      const updateBody: UpdateFaq = {
        answer: 'Updated description of penetration testing methodology.',
      };

      let requestedMethod = '';
      let requestedHeaders: Record<string, string> = {};
      let requestedBody: Record<string, unknown> | null = null;

      const mockFetch = vi.fn().mockImplementation((_url: string | URL, init?: RequestInit) => {
        requestedMethod = init?.method || '';
        requestedHeaders = init?.headers as Record<string, string>;
        requestedBody = JSON.parse(String(init?.body));
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                ...realFaqPayload,
                ...updateBody,
                revision: 3,
              },
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json', ETag: '"3"' },
            },
          ),
        );
      });
      globalThis.fetch = mockFetch;

      const result = await updateFaq('64f1a2b3c4d5e6f7a8b9c0d1', 2, updateBody);
      expect(requestedMethod).toBe('PATCH');
      expect(requestedHeaders['If-Match']).toBe('"2"');
      expect(requestedBody).toEqual(updateBody);
      expect(result.data.answer).toBe(updateBody.answer);
      expect(result.revision).toBe(3);
      expect(result.etag).toBe(3);
    });
  });

  describe('deleteFaq', () => {
    it('sends DELETE with quoted If-Match header and returns success', async () => {
      let requestedMethod = '';
      let requestedHeaders: Record<string, string> = {};

      const mockFetch = vi.fn().mockImplementation((_url: string | URL, init?: RequestInit) => {
        requestedMethod = init?.method || '';
        requestedHeaders = init?.headers as Record<string, string>;
        return Promise.resolve(
          new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      });
      globalThis.fetch = mockFetch;

      const result = await deleteFaq('64f1a2b3c4d5e6f7a8b9c0d1', 4);
      expect(requestedMethod).toBe('DELETE');
      expect(requestedHeaders['If-Match']).toBe('"4"');
      expect(result).toEqual({ success: true });
    });
  });
});
