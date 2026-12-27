import { describe, it, expect, vi, beforeEach } from 'vitest';
import { siteConfig } from '../config/site';

vi.mock('../lib/api', () => ({
  getPublicServicesWithFallback: vi.fn(),
}));

vi.mock('../lib/downloads', () => ({
  getAvailableDownloads: vi.fn().mockReturnValue([]),
}));

vi.mock('../lib/products', () => ({
  getPublishedProducts: vi.fn().mockReturnValue([]),
}));

import { getPublicServicesWithFallback, type FallbackAwareServices } from '../lib/api';
import sitemap from '../app/sitemap';

describe('M12-3.2 ITEM B: Sitemap fake services guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('omits all /services/<slug> routes when services data is from fallback (isFallback: true)', async () => {
    const fallbackServices = [
      {
        slug: 'web-application-penetration-testing',
        title: 'Web Application Penetration Testing',
        category: 'security',
        summary: 'Web app pentest.',
        group: { slug: 'offensive', name: 'Offensive Security' },
        iconKey: 'shield',
        order: 1,
      },
      {
        slug: 'ai-agent-workflow-engineering',
        title: 'AI Agent & Workflow Engineering',
        category: 'ai',
        summary: 'AI agent pentest.',
        group: { slug: 'ai-defense', name: 'AI Defense' },
        iconKey: 'bot',
        order: 2,
      },
    ] as unknown as FallbackAwareServices;
    fallbackServices.isFallback = true;
    fallbackServices.source = 'fallback';

    vi.mocked(getPublicServicesWithFallback).mockResolvedValue(fallbackServices);

    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    // Core static routes must be present
    expect(urls).toContain(`${siteConfig.siteUrl}`);
    expect(urls).toContain(`${siteConfig.siteUrl}/services`);
    expect(urls).toContain(`${siteConfig.siteUrl}/company`);
    expect(urls).toContain(`${siteConfig.siteUrl}/contact`);

    // MUST NOT contain any service detail slugs when data is fallback
    const serviceDetailUrls = urls.filter((url) =>
      url.startsWith(`${siteConfig.siteUrl}/services/`),
    );
    expect(serviceDetailUrls).toEqual([]);
  });

  it('includes every real service slug when data is from real API (isFallback: false)', async () => {
    const realServices = [
      {
        slug: 'cloud-penetration-testing',
        title: 'Cloud Penetration Testing',
        category: 'security',
        summary: 'Real cloud security review.',
        group: { slug: 'offensive', name: 'Offensive Security' },
        iconKey: 'shield',
        order: 1,
      },
      {
        slug: 'custom-ai-defense',
        title: 'Custom AI Defense',
        category: 'ai',
        summary: 'Real AI assessment.',
        group: { slug: 'ai-defense', name: 'AI Defense' },
        iconKey: 'bot',
        order: 2,
      },
    ] as unknown as FallbackAwareServices;
    realServices.isFallback = false;
    realServices.source = 'api';

    vi.mocked(getPublicServicesWithFallback).mockResolvedValue(realServices);

    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls).toContain(`${siteConfig.siteUrl}/services/cloud-penetration-testing`);
    expect(urls).toContain(`${siteConfig.siteUrl}/services/custom-ai-defense`);
  });
});

