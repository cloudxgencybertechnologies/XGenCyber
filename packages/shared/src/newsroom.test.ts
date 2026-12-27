import { describe, it, expect } from 'vitest';
import {
  NewsCategories,
  NewsSeverities,
  NewsStatuses,
  NewsCategoryLabels,
  NewsSeverityLabels,
  validateSourceUrl,
  generateNewsSlug,
  CreateNewsItemSchema,
  PublicNewsroomQuerySchema,
  SourceUrlSchema,
} from './index.js';

describe('M12-5 Shared: Newsroom Schemas & Source URL Validation', () => {
  describe('Constants and Enums', () => {
    it('defines exactly the 5 required newsroom categories', () => {
      expect(NewsCategories).toEqual([
        'threat-intel',
        'vulnerability',
        'industry',
        'exploit',
        'research',
      ]);
      expect(Object.keys(NewsCategoryLabels)).toEqual([...NewsCategories]);
    });

    it('defines exactly the 4 severity levels with labels', () => {
      expect(NewsSeverities).toEqual(['critical', 'high', 'medium', 'low']);
      expect(Object.keys(NewsSeverityLabels)).toEqual([...NewsSeverities]);
    });

    it('defines draft and published statuses', () => {
      expect(NewsStatuses).toEqual(['draft', 'published']);
    });
  });

  describe('validateSourceUrl Security Rules', () => {
    it('accepts valid https URLs without credentials', () => {
      const validUrls = [
        'https://example.com',
        'https://www.cisa.gov/news-events/alerts/2026/10/critical-flaw',
        'https://sub.domain.co.uk/path/to/report?id=123&sort=desc#section',
        'https://security.blog/post/zero-day-found',
      ];
      for (const u of validUrls) {
        const res = validateSourceUrl(u);
        expect(res.valid).toBe(true);
        expect(res.url).toBeDefined();
        expect(res.error).toBeUndefined();
      }
    });

    it('rejects non-https protocols', () => {
      const invalidProtocols = [
        'http://example.com/news',
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'vbscript:msgbox(1)',
        'file:///etc/passwd',
        'ftp://files.example.com/doc',
      ];
      for (const u of invalidProtocols) {
        const res = validateSourceUrl(u);
        expect(res.valid).toBe(false);
        expect(res.error).toContain('https://');
      }
    });

    it('rejects mixed-case and percent-encoded forbidden schemes', () => {
      const tricks = [
        'JaVaScRiPt:alert(1)',
        'hTTp://example.com',
        'DATA:text/html,evil',
        '%6a%61%76%61%73%63%72%69%70%74%3aalert(1)',
      ];
      for (const u of tricks) {
        const res = validateSourceUrl(u);
        expect(res.valid).toBe(false);
      }
    });

    it('rejects URLs with embedded credentials', () => {
      const credUrls = [
        'https://user:password@evil.com/article',
        'https://admin@example.com/doc',
      ];
      for (const u of credUrls) {
        const res = validateSourceUrl(u);
        expect(res.valid).toBe(false);
        expect(res.error).toContain('credentials');
      }
    });

    it('rejects URLs containing whitespace, newlines, tabs, and control characters', () => {
      const dirtyUrls = [
        'https://example.com/path with spaces',
        'https://example.com/path\n',
        'https://example.com/path\t',
        'https://example.com/\x00evil',
      ];
      for (const u of dirtyUrls) {
        const res = validateSourceUrl(u);
        expect(res.valid).toBe(false);
      }
    });

    it('rejects URLs exceeding 500 characters and empty strings', () => {
      const longUrl = 'https://example.com/' + 'a'.repeat(500);
      expect(validateSourceUrl(longUrl).valid).toBe(false);
      expect(validateSourceUrl('').valid).toBe(false);
      expect(validateSourceUrl('   ').valid).toBe(false);
    });

    it('integrates with SourceUrlSchema zod refinement', () => {
      expect(SourceUrlSchema.safeParse('https://example.com/news').success).toBe(true);
      expect(SourceUrlSchema.safeParse('http://example.com/news').success).toBe(false);
      expect(SourceUrlSchema.safeParse('javascript:void(0)').success).toBe(false);
    });
  });

  describe('Slug Generation', () => {
    it('generates kebab-case slug with short random suffix', () => {
      const slug = generateNewsSlug('CISA Issues Urgent Advisory for Critical Infrastructure');
      expect(slug).toMatch(/^cisa-issues-urgent-advisory-for-critical-infrastructure-[a-z0-9]{6}$/);
    });

    it('handles titles with non-alphanumeric characters safely', () => {
      const slug = generateNewsSlug('OpenSSL Vulnerability: CVE-2026-9999 [Patched!]');
      expect(slug).toMatch(/^openssl-vulnerability-cve-2026-9999-patched-[a-z0-9]{6}$/);
    });
  });

  describe('NewsItem Schemas', () => {
    it('validates a valid create payload', () => {
      const input = {
        title: 'Zero-day vulnerability discovered in widespread enterprise VPN',
        summary: 'Researchers identified an unauthenticated remote code execution flaw in multiple VPN appliances.',
        category: 'vulnerability' as const,
        severity: 'critical' as const,
        sourceName: 'SecurityWeek',
        sourceUrl: 'https://www.securityweek.com/vpn-zero-day',
        itemDate: new Date('2026-10-20'),
      };
      const parsed = CreateNewsItemSchema.safeParse(input);
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.status).toBe('draft');
      }
    });

    it('rejects bracket placeholders in title, summary, and sourceName', () => {
      const base = {
        category: 'industry' as const,
        sourceUrl: 'https://example.com/news',
        itemDate: new Date('2026-10-20'),
      };

      expect(
        CreateNewsItemSchema.safeParse({
          ...base,
          title: 'Article about [COMPANY_NAME] services',
          summary: 'Valid summary.',
          sourceName: 'Source',
        }).success,
      ).toBe(false);

      expect(
        CreateNewsItemSchema.safeParse({
          ...base,
          title: 'Valid title',
          summary: 'Summary with [PLACEHOLDER] text.',
          sourceName: 'Source',
        }).success,
      ).toBe(false);

      expect(
        CreateNewsItemSchema.safeParse({
          ...base,
          title: 'Valid title',
          summary: 'Valid summary.',
          sourceName: '[SOURCE_NAME]',
        }).success,
      ).toBe(false);
    });

    it('rejects future itemDate', () => {
      const futureDate = new Date(Date.now() + 86400000 * 5); // 5 days in future
      const res = CreateNewsItemSchema.safeParse({
        title: 'Valid title',
        summary: 'Valid summary.',
        category: 'exploit' as const,
        sourceName: 'Source',
        sourceUrl: 'https://example.com/news',
        itemDate: futureDate,
      });
      expect(res.success).toBe(false);
    });

    it('strictly validates public query parameters', () => {
      // Valid default
      expect(PublicNewsroomQuerySchema.safeParse({}).data).toEqual({ page: 1 });

      // Valid with category
      expect(
        PublicNewsroomQuerySchema.safeParse({ page: '2', category: 'threat-intel' }).data,
      ).toEqual({ page: 2, category: 'threat-intel' });

      // Invalid page <= 0
      expect(PublicNewsroomQuerySchema.safeParse({ page: 0 }).success).toBe(false);
      expect(PublicNewsroomQuerySchema.safeParse({ page: -1 }).success).toBe(false);

      // Page > 1000
      expect(PublicNewsroomQuerySchema.safeParse({ page: 1001 }).success).toBe(false);

      // Invalid category
      expect(PublicNewsroomQuerySchema.safeParse({ category: 'invalid-cat' }).success).toBe(false);
    });
  });
});
