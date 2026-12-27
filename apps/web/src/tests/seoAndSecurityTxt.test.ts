import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import robots from '../app/robots';
import sitemap from '../app/sitemap';
import { GET as getSecurityTxt } from '../app/.well-known/security.txt/route';
import { safeJsonLd } from '../lib/safeJsonLd';
import { siteConfig } from '../config/site';

vi.mock('../lib/api', () => ({
  getPublicServicesWithFallback: vi.fn().mockResolvedValue([
    {
      slug: 'penetration-testing',
      title: 'Penetration Testing',
      category: 'security',
      summary: 'Adversary emulation.',
      group: { slug: 'offensive', name: 'Offensive Security' },
      iconKey: 'scan-search',
      order: 1,
    },
    {
      slug: 'ai-security-review',
      title: 'AI Security Review',
      category: 'ai',
      summary: 'Model architecture review.',
      group: { slug: 'ai-defense', name: 'AI Defense' },
      iconKey: 'bot',
      order: 2,
    },
  ]),
  getPublicServiceDetail: vi.fn().mockImplementation(async (slug: string) => ({
    ok: true,
    data: {
      slug,
      title: 'Penetration Testing',
      category: 'security',
      summary: 'Adversary emulation.',
      group: { slug: 'offensive', name: 'Offensive Security' },
      iconKey: 'scan-search',
      seo: {
        title: 'Penetration Testing Assessment',
        description: 'Offensive security assessment.',
      },
      overview: [],
      audience: [],
      deliverables: [],
      processSteps: [],
      standards: [],
      faqs: [],
      relatedServices: [],
      publishedAt: new Date(),
    },
  })),
}));

describe('Item H: robots.ts (D10)', () => {
  it('generates valid robots configuration with allow all and no admin mention', () => {
    const config = robots();
    expect(config.rules).toBeDefined();
    const rules = Array.isArray(config.rules) ? config.rules : [config.rules];
    const firstRule = rules[0];
    expect(firstRule).toBeDefined();
    if (firstRule) {
      expect(firstRule.userAgent).toBe('*');
      expect(firstRule.allow).toBe('/');
    }
    expect(JSON.stringify(config).toLowerCase()).not.toContain('admin');
    expect(config.sitemap).toBe(`${siteConfig.siteUrl}/sitemap.xml`);
  });
});

describe('Item H: sitemap.ts (D10)', () => {
  it('generates sitemap with static pages and published service URLs from cached API client', async () => {
    const urls = await sitemap();
    expect(urls.length).toBeGreaterThanOrEqual(4);

    const locations = urls.map((entry) => entry.url);
    expect(locations).toContain(`${siteConfig.siteUrl}`);
    expect(locations).toContain(`${siteConfig.siteUrl}/services`);
    expect(locations).toContain(`${siteConfig.siteUrl}/company`);
    expect(locations).toContain(`${siteConfig.siteUrl}/contact`);
    expect(locations).toContain(`${siteConfig.siteUrl}/services/penetration-testing`);
    expect(locations).toContain(`${siteConfig.siteUrl}/services/ai-security-review`);

    // No admin in sitemap
    for (const loc of locations) {
      expect(loc.toLowerCase()).not.toContain('admin');
    }
  });
});

describe('Item H: security.txt (D10) & ITEM 5 hardening', () => {
  it('serves text/plain; charset=utf-8 with nosniff header, future ISO 8601 Expires, valid Contact, and Canonical URL', async () => {
    const res = await getSecurityTxt();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');

    const text = await res.text();
    expect(text).toContain('Contact: mailto:');
    expect(text).toContain('Expires:');
    expect(text).toContain('Preferred-Languages:');
    expect(text).toContain('Canonical:');
    expect(text).not.toContain('[DOMAIN]');
    expect(text).not.toContain('[SECURITY_CONTACT_EMAIL]');
    expect(text).not.toContain('Policy:'); // Removed until M7b adds /security-policy

    // Parse Expires line
    const match = text.match(/Expires:\s*([^\r\n]+)/);
    expect(match).not.toBeNull();
    const expiresStr = match?.[1]?.trim() ?? '';
    const expiresDate = new Date(expiresStr);

    expect(!isNaN(expiresDate.getTime())).toBe(true);
    expect(expiresDate.toISOString()).toBe(expiresStr);
    expect(expiresDate.getTime()).toBeGreaterThan(Date.now());
    // Less than 366 days in the future (RFC 9116 Section 2.5.5)
    const diffDays = (expiresDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
    expect(diffDays).toBeLessThan(366);
  });

  it('fails production startup if SECURITY_CONTACT_EMAIL is missing or invalid placeholder', async () => {
    const { validateWebEnv } = await import('../config/env');

    expect(() =>
      validateWebEnv({
        NODE_ENV: 'production',
        API_INTERNAL_URL: 'https://api.internal',
        NEXT_PUBLIC_API_URL: 'https://api.example.com',
        NEXT_PUBLIC_SITE_URL: 'https://example.com',
        REVALIDATE_SECRET: 'a_long_cryptographically_secure_random_secret_32_chars',
        // Missing SECURITY_CONTACT_EMAIL
      })
    ).toThrow(/SECURITY_CONTACT_EMAIL/);

    expect(() =>
      validateWebEnv({
        NODE_ENV: 'production',
        API_INTERNAL_URL: 'https://api.internal',
        NEXT_PUBLIC_API_URL: 'https://api.example.com',
        NEXT_PUBLIC_SITE_URL: 'https://example.com',
        REVALIDATE_SECRET: 'a_long_cryptographically_secure_random_secret_32_chars',
        SECURITY_CONTACT_EMAIL: 'security@example.invalid',
      })
    ).toThrow(/SECURITY_CONTACT_EMAIL/);
  });

  it('ensures security.txt content contains no "[" bracket placeholders in production mode', async () => {
    const res = await getSecurityTxt();
    const text = await res.text();
    // In production or configured mode, no bracket placeholders exist
    expect(text).not.toMatch(/\[[A-Z0-9_]+\]/);
  });

  it('fails if public/.well-known/security.txt exists again (route handler is single source of truth)', () => {
    const filePath = path.resolve(__dirname, '../../public/.well-known/security.txt');
    expect(fs.existsSync(filePath)).toBe(false);
  });
});

describe('Item H: Organization JSON-LD (D5)', () => {
  it('formats schema.org Organization safely without script breakout', () => {
    const orgData = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: siteConfig.siteName,
      url: siteConfig.siteUrl,
      description: siteConfig.description,
    };

    const serialized = safeJsonLd(orgData);
    expect(serialized).not.toContain('</script>');
    expect(serialized).toContain(`"name":"${siteConfig.siteName}"`);
    expect(JSON.parse(serialized)).toEqual(orgData);
  });
});

describe('Item I: D4 Canonical and D5 noindex assertions', () => {
  it('asserts all page canonicals are unique and each equals its own URL (D4)', async () => {
    const HomeModule = await import('../app/page');
    const ServicesModule = await import('../app/services/page');
    const ServiceDetailModule = await import('../app/services/[slug]/page');
    const CompanyModule = await import('../app/company/page');
    const ContactModule = await import('../app/contact/page');
    const ResourcesModule = await import('../app/resources/page');
    const PrivacyModule = await import('../app/privacy/page');
    const TermsModule = await import('../app/terms/page');

    const serviceDetailMeta = await ServiceDetailModule.generateMetadata({
      params: Promise.resolve({ slug: 'penetration-testing' }),
    });

    const pages = [
      { name: 'Home', meta: HomeModule.metadata, expectedUrl: `${siteConfig.siteUrl}` },
      { name: 'Services', meta: ServicesModule.metadata, expectedUrl: `${siteConfig.siteUrl}/services` },
      {
        name: 'ServiceDetail',
        meta: serviceDetailMeta,
        expectedUrl: `${siteConfig.siteUrl}/services/penetration-testing`,
      },
      { name: 'Company', meta: CompanyModule.metadata, expectedUrl: `${siteConfig.siteUrl}/company` },
      { name: 'Contact', meta: ContactModule.metadata, expectedUrl: `${siteConfig.siteUrl}/contact` },
      { name: 'Resources', meta: ResourcesModule.metadata, expectedUrl: `${siteConfig.siteUrl}/resources` },
      { name: 'Privacy', meta: PrivacyModule.metadata, expectedUrl: `${siteConfig.siteUrl}/privacy` },
      { name: 'Terms', meta: TermsModule.metadata, expectedUrl: `${siteConfig.siteUrl}/terms` },
    ];

    const canonicals: string[] = [];

    for (const page of pages) {
      const canonical = page.meta.alternates?.canonical;
      expect(canonical, `Page ${page.name} must define alternates.canonical`).toBeDefined();
      expect(canonical).toBe(page.expectedUrl);
      canonicals.push(canonical as string);
    }

    // All canonicals must be unique
    const uniqueCanonicals = new Set(canonicals);
    expect(uniqueCanonicals.size).toBe(canonicals.length);
  });

  it('asserts /privacy, /terms and /resources set robots noindex and are omitted from sitemap (D5)', async () => {
    const ResourcesModule = await import('../app/resources/page');
    const PrivacyModule = await import('../app/privacy/page');
    const TermsModule = await import('../app/terms/page');

    expect(ResourcesModule.metadata.robots).toEqual({ index: false, follow: false });
    expect(PrivacyModule.metadata.robots).toEqual({ index: false, follow: false });
    expect(TermsModule.metadata.robots).toEqual({ index: false, follow: false });

    const sitemapEntries = await sitemap();
    const sitemapUrls = sitemapEntries.map((entry) => entry.url);

    // Omitted from sitemap
    expect(sitemapUrls).not.toContain(`${siteConfig.siteUrl}/resources`);
    expect(sitemapUrls).not.toContain(`${siteConfig.siteUrl}/privacy`);
    expect(sitemapUrls).not.toContain(`${siteConfig.siteUrl}/terms`);

    // Required routes kept in sitemap
    expect(sitemapUrls).toContain(`${siteConfig.siteUrl}`);
    expect(sitemapUrls).toContain(`${siteConfig.siteUrl}/services`);
    expect(sitemapUrls).toContain(`${siteConfig.siteUrl}/company`);
    expect(sitemapUrls).toContain(`${siteConfig.siteUrl}/contact`);
    expect(sitemapUrls).toContain(`${siteConfig.siteUrl}/services/penetration-testing`);
    expect(sitemapUrls).toContain(`${siteConfig.siteUrl}/services/ai-security-review`);
  });
});

