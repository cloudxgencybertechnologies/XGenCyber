/** @vitest-environment jsdom */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import NewsroomPage, { generateMetadata } from '../app/newsroom/page';
import * as newsroomApi from '../lib/newsroomApi';
import type { PublicNewsItem } from '@site/shared';

describe('Newsroom Page Unit Tests (M12-5)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  const mockNewsItem: PublicNewsItem = {
    id: '6ae33ac77b542c68cfa42515',
    slug: 'critical-flaw-in-gateway-abc123',
    title: 'Critical RCE Flaw in Gateway Appliance',
    summary: 'A critical vulnerability allows unauthenticated attackers to execute commands.',
    category: 'vulnerability',
    severity: 'critical',
    sourceName: 'Security Advisories',
    sourceUrl: 'https://advisory.example.com/cve-2026-9999',
    itemDate: new Date('2026-10-20T12:00:00.000Z'),
  };

  it('renders honest empty state and noindex when 0 items are published', async () => {
    vi.spyOn(newsroomApi, 'getPublicNewsroom').mockResolvedValue({
      ok: true,
      data: { data: [], total: 0, page: 1, totalPages: 1, availableCategories: [] },
    });

    const meta = await generateMetadata();
    expect(meta.robots).toEqual({ index: false, follow: false });

    const jsx = await NewsroomPage({ searchParams: Promise.resolve({}) });
    const { container } = render(jsx);

    expect(screen.getByText('No news updates published yet')).toBeDefined();
    expect(
      screen.getByText('Curated news updates will appear here once published.'),
    ).toBeDefined();
    expect(container.querySelector('article')).toBeNull();
  });

  it('renders newsroom feed with category filters, cards, and editorial note when items exist', async () => {
    vi.spyOn(newsroomApi, 'getPublicNewsroom').mockResolvedValue({
      ok: true,
      data: {
        data: [mockNewsItem],
        total: 1,
        page: 1,
        totalPages: 1,
        availableCategories: ['vulnerability'],
      },
    });

    const meta = await generateMetadata();
    expect(meta.robots).toEqual({ index: true, follow: true });

    const jsx = await NewsroomPage({ searchParams: Promise.resolve({}) });
    render(jsx);

    // Title and summary
    expect(screen.getByText('Critical RCE Flaw in Gateway Appliance')).toBeDefined();
    expect(
      screen.getByText(
        'A critical vulnerability allows unauthenticated attackers to execute commands.',
      ),
    ).toBeDefined();

    // Editorial note
    expect(
      screen.getByText(
        'Summaries are written by our team. Follow the link for the original article.',
      ),
    ).toBeDefined();

    // Badges
    expect(screen.getAllByText('Vulnerability').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Critical')).toBeDefined();

    // Source info
    expect(screen.getByText('Security Advisories')).toBeDefined();

    // Links check
    const links = screen.getAllByRole('link', { name: /Critical RCE Flaw in Gateway Appliance/i });
    expect(links.length).toBeGreaterThanOrEqual(1);
    const link = links[0]!;
    expect(link.getAttribute('href')).toBe('https://advisory.example.com/cve-2026-9999');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer nofollow');

    // Accessibility hint
    const srHints = screen.getAllByText('(opens in a new tab)');
    expect(srHints.length).toBeGreaterThanOrEqual(1);
  });

  it('renders stored XSS inertly in title, summary, and sourceName without injecting DOM elements', async () => {
    const xssItem: PublicNewsItem = {
      id: '6ae33ac77b542c68cfa42599',
      slug: 'xss-exploit-news-999999',
      title: '<script>alert("xss-title")</script>',
      summary: '<img src=x onerror="alert(\'xss-summary\')" /><b onmouseover="alert(1)">hover</b>',
      category: 'exploit',
      severity: 'high',
      sourceName: '<svg onload="alert(\'xss-source\')">Source</svg>',
      sourceUrl: 'https://security.example.com/exploit-advisory',
      itemDate: new Date('2026-10-21T12:00:00.000Z'),
    };

    vi.spyOn(newsroomApi, 'getPublicNewsroom').mockResolvedValue({
      ok: true,
      data: {
        data: [xssItem],
        total: 1,
        page: 1,
        totalPages: 1,
        availableCategories: ['exploit'],
      },
    });

    const jsx = await NewsroomPage({ searchParams: Promise.resolve({}) });
    const { container } = render(jsx);

    // Assert literal text is rendered without creating script, img, or svg tags from payloads
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.querySelector('svg[onload]')).toBeNull();

    expect(screen.getByText('<script>alert("xss-title")</script>')).toBeDefined();
    expect(
      screen.getByText(
        '<img src=x onerror="alert(\'xss-summary\')" /><b onmouseover="alert(1)">hover</b>',
      ),
    ).toBeDefined();
  });

  it('never renders an invalid, javascript:, or non-https sourceUrl as an interactive link', async () => {
    const unsafeItem: PublicNewsItem = {
      id: '6ae33ac77b542c68cfa42598',
      slug: 'unsafe-source-item-888888',
      title: 'Item With Unsafe Source URL',
      summary: 'Advisory item with corrupted or tampered source URL.',
      category: 'research',
      severity: 'low',
      sourceName: 'Untrusted Site',
      sourceUrl: 'javascript:alert(1)',
      itemDate: new Date('2026-10-21T12:00:00.000Z'),
    };

    vi.spyOn(newsroomApi, 'getPublicNewsroom').mockResolvedValue({
      ok: true,
      data: {
        data: [unsafeItem],
        total: 1,
        page: 1,
        totalPages: 1,
        availableCategories: ['research'],
      },
    });

    const jsx = await NewsroomPage({ searchParams: Promise.resolve({}) });
    const { container } = render(jsx);

    // Title is rendered as plain text
    expect(screen.getByText('Item With Unsafe Source URL')).toBeDefined();

    // No anchor tag should have href="javascript:alert(1)"
    expect(container.querySelector('a[href*="javascript"]')).toBeNull();
    expect(container.querySelector('a[href="javascript:alert(1)"]')).toBeNull();
    expect(screen.queryByRole('link', { name: /Read original/i })).toBeNull();
  });
});
