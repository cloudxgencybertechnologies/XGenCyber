/** @vitest-environment jsdom */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import BlogListPage, { generateMetadata as generateListMetadata } from '../app/blog/page';
import BlogPostDetailPage, { generateMetadata as generateDetailMetadata } from '../app/blog/[slug]/page';
import * as blogApi from '../lib/blogApi';
import type { PublicPostCard, PublicPostDetail } from '@site/shared';

describe('Blog Pages Unit Tests (M12-4)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const mockPostCard: PublicPostCard = {
    id: '6ae33ac77b542c68cfa42512',
    slug: 'zero-trust-architecture-guide',
    title: 'Zero Trust Architecture Guide',
    excerpt: 'Comprehensive guide to adopting Zero Trust in modern networks.',
    category: 'security-insights',
    tags: ['zero-trust', 'network'],
    authorName: 'Admin Writer',
    publishedAt: new Date('2026-10-15T10:00:00.000Z'),
    readingMinutes: 3,
    coverImage: { alt: 'Zero Trust Network Architecture Diagram' },
  };

  const mockPostDetail: PublicPostDetail = {
    ...mockPostCard,
    body: '## Overview\nZero Trust architecture is an enterprise security model.\n## Principles\nNever trust, always verify.\n## Implementation\nStep by step guide.',
    toc: [
      { id: 'overview', text: 'Overview', level: 2 },
      { id: 'principles', text: 'Principles', level: 2 },
      { id: 'implementation', text: 'Implementation', level: 2 },
    ],
  };

  it('renders honest empty state and noindex when 0 posts are published', async () => {
    vi.spyOn(blogApi, 'getPublicBlogPosts').mockResolvedValue({
      ok: true,
      data: { data: [], total: 0, page: 1, totalPages: 1 },
    });

    const meta = await generateListMetadata();
    expect(meta.robots).toEqual({ index: false, follow: false });

    const jsx = await BlogListPage({ searchParams: Promise.resolve({}) });
    const { container } = render(jsx);

    expect(screen.getByText('No articles published yet')).toBeDefined();
    expect(container.querySelector('article')).toBeNull();
  });

  it('renders blog list with category filter and post cards when posts exist', async () => {
    vi.spyOn(blogApi, 'getPublicBlogPosts').mockResolvedValue({
      ok: true,
      data: { data: [mockPostCard], total: 1, page: 1, totalPages: 1 },
    });

    const meta = await generateListMetadata();
    expect(meta.robots).toEqual({ index: true, follow: true });

    const jsx = await BlogListPage({ searchParams: Promise.resolve({}) });
    render(jsx);

    expect(screen.getByText('Zero Trust Architecture Guide')).toBeDefined();
    expect(screen.getAllByText('Security Insights').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('#zero-trust')).toBeDefined();
  });

  it('renders blog post detail with h1, cover image, TOC and markdown body', async () => {
    vi.spyOn(blogApi, 'getPublicBlogPostBySlug').mockResolvedValue({
      ok: true,
      data: mockPostDetail,
    });

    const meta = await generateDetailMetadata({
      params: Promise.resolve({ slug: 'zero-trust-architecture-guide' }),
    });
    expect(meta.title).toBe('Zero Trust Architecture Guide');

    const jsx = await BlogPostDetailPage({
      params: Promise.resolve({ slug: 'zero-trust-architecture-guide' }),
    });
    const { container } = render(jsx);

    const h1 = container.querySelector('h1');
    expect(h1).not.toBeNull();
    expect(h1?.textContent).toBe('Zero Trust Architecture Guide');

    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('/api/v1/public/blog/zero-trust-architecture-guide/cover');
    expect(img?.getAttribute('alt')).toBe('Zero Trust Network Architecture Diagram');

    expect(screen.getByRole('navigation', { name: 'Table of contents' })).toBeDefined();
    expect(screen.getByText('Never trust, always verify.')).toBeDefined();
  });

  it('renders title, excerpt, tags, alt text, and authorName containing script/onerror/link payloads inertly without XSS', async () => {
    const xssPayload = '<script>alert("xss")</script><img src=x onerror=alert(1)>';
    const xssPostDetail: PublicPostDetail = {
      id: '6ae33ac77b542c68cfa42599',
      slug: 'xss-safety-test',
      title: `Safe Title ${xssPayload}`,
      excerpt: `Safe Excerpt ${xssPayload}`,
      category: 'security-insights',
      tags: ['xss-tag'],
      authorName: `Safe Author ${xssPayload}`,
      publishedAt: new Date('2026-10-15T10:00:00.000Z'),
      readingMinutes: 1,
      coverImage: { alt: `Safe Alt ${xssPayload}` },
      body: 'Body text with [malicious link](javascript:alert(1)) and normal text.',
      toc: [],
    };

    vi.spyOn(blogApi, 'getPublicBlogPostBySlug').mockResolvedValue({
      ok: true,
      data: xssPostDetail,
    });

    const jsx = await BlogPostDetailPage({
      params: Promise.resolve({ slug: 'xss-safety-test' }),
    });
    const { container } = render(jsx);

    // Assert no executable script or img[onerror] elements were created in DOM (excluding structured data JSON-LD)
    const executableScripts = Array.from(container.querySelectorAll('script')).filter(
      (s) => s.type !== 'application/ld+json',
    );
    expect(executableScripts).toHaveLength(0);
    const imgs = container.querySelectorAll('img');
    for (const img of imgs) {
      expect(img.getAttribute('onerror')).toBeNull();
    }
    // Assert javascript: links are inert text
    const links = container.querySelectorAll('a');
    for (const link of links) {
      expect(link.getAttribute('href')).not.toContain('javascript:');
    }
    // Content is rendered as inert text
    expect(container.textContent).toContain('Safe Title');
    expect(container.textContent).toContain('Safe Author');
  });
});
