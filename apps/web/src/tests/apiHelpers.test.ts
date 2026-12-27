import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getPublicTeam,
  getPublicTeamWithFallback,
  getCompanySettings,
  getContactSettings,
  getPublicServiceDetail,
  getPublicServices,
} from '../lib/api.js';
import {
  FALLBACK_TEAM,
  FALLBACK_COMPANY_STORY,
  FALLBACK_SITE_CONTACT,
  FALLBACK_FAQS,
} from '../lib/fallbacks.js';

describe('Item C: API Helpers, ApiResult Reasons & Fallbacks (D7, D8)', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  describe('D7: ApiResult Typed Reasons (200, 404, 500, timeout, bad JSON, invalid slug)', () => {
    it('returns { ok: true, data } on 200 with valid schema', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: '507f1f77bcf86cd799439011',
                name: 'Alice Smith',
                roleTitle: 'Security Lead',
                bio: 'Specialist in offensive security.',
                credentials: ['OSCP'],
                initials: 'AS',
                order: 1,
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      );

      const res = await getPublicTeam();
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data).toHaveLength(1);
        expect(res.data[0]?.name).toBe('Alice Smith');
      }
    });

    it('returns { ok: false, reason: "not_found" } on HTTP 404', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found' } }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        })
      );

      const res = await getPublicServiceDetail('valid-service');
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.reason).toBe('not_found');
      }
    });

    it('returns { ok: false, reason: "unavailable" } on HTTP 500', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response('Internal server error', {
          status: 500,
          headers: { 'content-type': 'text/plain' },
        })
      );

      const res = await getPublicServices();
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.reason).toBe('unavailable');
      }
    });

    it('returns { ok: false, reason: "unavailable" } on network/fetch timeout', async () => {
      const abortError = new Error('The operation was aborted');
      abortError.name = 'TimeoutError';
      fetchSpy.mockRejectedValueOnce(abortError);

      const res = await getPublicTeam();
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.reason).toBe('unavailable');
      }
    });

    it('returns { ok: false, reason: "unavailable" } on malformed/bad JSON', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response('<html><body>502 Bad Gateway</body></html>', {
          status: 200, // Even if 200 status but malformed JSON
          headers: { 'content-type': 'text/html' },
        })
      );

      const res = await getPublicTeam();
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.reason).toBe('unavailable');
      }
    });

    it('returns { ok: false, reason: "unavailable" } on schema validation failure', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [{ invalidField: 123 }], // Does not match PublicTeamMemberSchema
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      );

      const res = await getPublicTeam();
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.reason).toBe('unavailable');
      }
    });

    it('invalid slug returns { ok: false, reason: "not_found" } and sends NO network request', async () => {
      const invalidSlugs = ['UPPERCASE', 'slug_with_underscore', 'slug/slash', '../escape', 'a'.repeat(101)];
      for (const slug of invalidSlugs) {
        fetchSpy.mockClear();
        const res = await getPublicServiceDetail(slug);
        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.reason).toBe('not_found');
        }
        expect(fetchSpy).not.toHaveBeenCalled();
      }
    });
  });

  describe('D8: Fallbacks Specification (FALLBACK_TEAM, STORY, SITE_CONTACT, FAQs)', () => {
    it('FALLBACK_TEAM is an EMPTY array with no fake people', () => {
      expect(FALLBACK_TEAM).toEqual([]);
      expect(FALLBACK_TEAM).toHaveLength(0);
    });

    it('getPublicTeamWithFallback returns FALLBACK_TEAM (empty array) when API fails', async () => {
      fetchSpy.mockRejectedValueOnce(new Error('Network error'));
      const team = await getPublicTeamWithFallback();
      expect(team).toEqual([]);
    });

    it('FALLBACK_COMPANY_STORY has bracket placeholder text and facts array', () => {
      expect(FALLBACK_COMPANY_STORY.paragraphs.length).toBeGreaterThan(0);
      expect(FALLBACK_COMPANY_STORY.paragraphs[0]).toContain('[');
      expect(FALLBACK_COMPANY_STORY.paragraphs[0]).toContain(']');
      expect(Array.isArray(FALLBACK_COMPANY_STORY.facts)).toBe(true);
    });

    it('FALLBACK_SITE_CONTACT uses bracket placeholders', () => {
      expect(FALLBACK_SITE_CONTACT.email).toContain('[');
      expect(FALLBACK_SITE_CONTACT.email).toContain(']');
    });

    it('Company and contact FAQ fallbacks are empty arrays (only home FAQs in docs/CONTENT.md)', () => {
      const companyFaqs = FALLBACK_FAQS.filter((f) => f.scope === 'company');
      const contactFaqs = FALLBACK_FAQS.filter((f) => f.scope === 'contact');
      expect(companyFaqs).toEqual([]);
      expect(contactFaqs).toEqual([]);
    });

    it('getCompanySettings returns story with fallback and social settings', async () => {
      fetchSpy.mockRejectedValueOnce(new Error('Network down'));
      const settings = await getCompanySettings();
      expect(settings.story).toEqual(FALLBACK_COMPANY_STORY);
    });

    it('getContactSettings returns contact with fallback and social settings', async () => {
      fetchSpy.mockRejectedValueOnce(new Error('Network down'));
      const settings = await getContactSettings();
      expect(settings.contact).toEqual(FALLBACK_SITE_CONTACT);
    });
  });
});
