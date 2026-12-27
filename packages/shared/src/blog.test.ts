import { describe, it, expect } from 'vitest';
import {
  BlogCategories,
  BlogCategorySchema,
  PostSlugSchema,
  PostTitleSchema,
  PostExcerptSchema,
  PostTagSchema,
  PostTagsSchema,
  PublicBlogQuerySchema,
  parseMarkdown,
  sanitizeUrl,
  SHARED_MARKDOWN_FIXTURES,
} from './index.js';

describe('M12-4 Shared: Blog Schemas & Markdown Parser', () => {
  describe('Constants & Schemas', () => {
    it('defines exactly the 4 required blog categories', () => {
      expect(BlogCategories).toEqual([
        'security-insights',
        'ai',
        'company-news',
        'guides',
      ]);
    });

    it('validates blog category enum', () => {
      expect(BlogCategorySchema.safeParse('security-insights').success).toBe(true);
      expect(BlogCategorySchema.safeParse('ai').success).toBe(true);
      expect(BlogCategorySchema.safeParse('invalid-cat').success).toBe(false);
    });

    it('enforces slug rules (kebab-case, <= 80 chars)', () => {
      expect(PostSlugSchema.safeParse('valid-blog-post-slug').success).toBe(true);
      expect(PostSlugSchema.safeParse('Invalid_Slug').success).toBe(false);
      expect(PostSlugSchema.safeParse('a'.repeat(81)).success).toBe(false);
      expect(PostSlugSchema.safeParse('a'.repeat(80)).success).toBe(true);
    });

    it('rejects bracket placeholders in title and excerpt', () => {
      expect(PostTitleSchema.safeParse('Clean Security Title').success).toBe(true);
      expect(PostTitleSchema.safeParse('Title with [COMPANY_NAME] token').success).toBe(false);

      expect(PostExcerptSchema.safeParse('Clean excerpt text without tokens.').success).toBe(true);
      expect(PostExcerptSchema.safeParse('Excerpt containing [UNVERIFIED_DATA]').success).toBe(false);
    });

    it('validates tags (kebab-case, <= 30 chars, max 5 tags)', () => {
      expect(PostTagSchema.safeParse('cloud-security').success).toBe(true);
      expect(PostTagSchema.safeParse('Tag_With_Underscore').success).toBe(false);
      expect(PostTagSchema.safeParse('a'.repeat(31)).success).toBe(false);

      expect(PostTagsSchema.safeParse(['tag-one', 'tag-two', 'tag-three', 'tag-four', 'tag-five']).success).toBe(true);
      expect(PostTagsSchema.safeParse(['t1', 't2', 't3', 't4', 't5', 't6']).success).toBe(false);
    });

    it('validates public blog query parameters strictly', () => {
      const parsedDefault = PublicBlogQuerySchema.safeParse({});
      expect(parsedDefault.success).toBe(true);
      if (parsedDefault.success) {
        expect(parsedDefault.data.page).toBe(1);
      }

      const parsedValid = PublicBlogQuerySchema.safeParse({
        page: '5',
        category: 'guides',
        tag: 'pentest-guide',
      });
      expect(parsedValid.success).toBe(true);
      if (parsedValid.success) {
        expect(parsedValid.data.page).toBe(5);
        expect(parsedValid.data.category).toBe('guides');
        expect(parsedValid.data.tag).toBe('pentest-guide');
      }

      // Invalid page: negative, zero, over 1000
      expect(PublicBlogQuerySchema.safeParse({ page: '0' }).success).toBe(false);
      expect(PublicBlogQuerySchema.safeParse({ page: '-3' }).success).toBe(false);
      expect(PublicBlogQuerySchema.safeParse({ page: '1001' }).success).toBe(false);
      expect(PublicBlogQuerySchema.safeParse({ page: 'abc' }).success).toBe(false);

      // Invalid category or tag
      expect(PublicBlogQuerySchema.safeParse({ category: 'forbidden' }).success).toBe(false);
      expect(PublicBlogQuerySchema.safeParse({ tag: 'Bad Tag!' }).success).toBe(false);
    });
  });

  describe('Markdown Parser & XSS Sanitization', () => {
    it('sanitizes links allowing only https:, mailto:, and site-relative paths', () => {
      expect(sanitizeUrl('https://example.com/docs')).toEqual({
        href: 'https://example.com/docs',
        isExternal: true,
      });
      expect(sanitizeUrl('mailto:security@site.internal')).toEqual({
        href: 'mailto:security@site.internal',
        isExternal: false,
      });
      expect(sanitizeUrl('/blog/my-post')).toEqual({
        href: '/blog/my-post',
        isExternal: false,
      });

      // Blocked schemes
      expect(sanitizeUrl('javascript:alert(1)')).toBeNull();
      expect(sanitizeUrl('JaVaScRiPt:alert(1)')).toBeNull();
      expect(sanitizeUrl('  javascript:alert(1)  ')).toBeNull();
      expect(sanitizeUrl('\t\r\n\x00javascript:alert(1)')).toBeNull();
      expect(sanitizeUrl('data:text/html;base64,PHNjcmlwdD4=')).toBeNull();
      expect(sanitizeUrl('vbscript:msgbox(1)')).toBeNull();
      expect(sanitizeUrl('jav%61script:alert(1)')).toBeNull();
      expect(sanitizeUrl('http://insecure.site')).toBeNull(); // http: forbidden; only https:
      expect(sanitizeUrl('//protocol-relative-evil.com')).toBeNull();
    });

    it('parses headings and treats # and ## as level 2 headings', () => {
      const doc = parseMarkdown('# Heading 1\n\n## Heading 2\n\n### Heading 3\n\n#### Heading 4');
      expect(doc.children).toHaveLength(4);
      expect(doc.children[0]).toMatchObject({ type: 'heading', level: 2, id: 'heading-1' });
      expect(doc.children[1]).toMatchObject({ type: 'heading', level: 2, id: 'heading-2' });
      expect(doc.children[2]).toMatchObject({ type: 'heading', level: 3, id: 'heading-3' });
      expect(doc.children[3]).toMatchObject({ type: 'heading', level: 4, id: 'heading-4' });

      expect(doc.toc).toEqual([
        { id: 'heading-1', text: 'Heading 1', level: 2 },
        { id: 'heading-2', text: 'Heading 2', level: 2 },
        { id: 'heading-3', text: 'Heading 3', level: 3 },
        { id: 'heading-4', text: 'Heading 4', level: 4 },
      ]);
    });

    it('calculates reading time (words / 200, minimum 1 min)', () => {
      const shortDoc = parseMarkdown('Small post with few words.');
      expect(shortDoc.readingMinutes).toBe(1);

      const words = Array.from({ length: 450 }, (_, i) => `word${i}`).join(' ');
      const longDoc = parseMarkdown(words);
      expect(longDoc.readingMinutes).toBe(3); // ceil(450 / 200) = 3
    });

    it('processes all shared markdown fixtures safely without throwing or executing XSS', () => {
      function extractAllText(node: unknown): string {
        if (!node || typeof node !== 'object') return '';
        let str = '';
        const rec = node as Record<string, unknown>;
        if (typeof rec.code === 'string') str += rec.code + ' ';
        if (typeof rec.value === 'string') str += rec.value + ' ';
        if (Array.isArray(rec.children)) {
          for (const c of rec.children) str += extractAllText(c);
        }
        if (Array.isArray(rec.items)) {
          for (const it of rec.items) str += extractAllText(it);
        }
        return str;
      }

      for (const fixture of SHARED_MARKDOWN_FIXTURES) {
        const doc = parseMarkdown(fixture.markdown);
        expect(doc.type).toBe('doc');
        const serialized = JSON.stringify(doc);
        const allText = extractAllText(doc);

        if (fixture.forbiddenStrings) {
          for (const forbidden of fixture.forbiddenStrings) {
            expect(serialized).not.toContain(forbidden);
          }
        }

        if (fixture.expectedTextContains) {
          for (const expected of fixture.expectedTextContains) {
            expect(allText).toContain(expected);
          }
        }
      }
    });
  });
});
