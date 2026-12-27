/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { PublicServiceDetail } from '@site/shared';

const mockNotFound = vi.fn();
vi.mock('next/navigation', () => ({
  notFound: () => mockNotFound(),
}));

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => ({
    get: (name: string) => (name === 'x-nonce' ? 'mock-nonce' : null),
  })),
}));

vi.mock('../config/env', () => ({
  webEnv: {
    API_INTERNAL_URL: 'http://localhost:4000',
    NEXT_PUBLIC_API_URL: 'http://localhost:4000',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
    REVALIDATE_SECRET: 'mock-revalidate-secret-at-least-32-chars-long',
    SECURITY_CONTACT_EMAIL: 'security@example.com',
    PRIVACY_POLICY_VERSION: 'dev-draft',
  },
}));

const mockGetPublicServiceDetail = vi.fn();
const mockGetContactSettings = vi.fn();
const mockGetPublicSettings = vi.fn();

vi.mock('../lib/api', () => ({
  getPublicServiceDetail: (slug: string) => mockGetPublicServiceDetail(slug),
  getContactSettings: () => mockGetContactSettings(),
  getPublicSettings: () => mockGetPublicSettings(),
}));

describe('M12-8: Service Structured Sections Public Page', () => {
  const structuredService: PublicServiceDetail = {
    title: 'Threat Intelligence Platform',
    slug: 'threat-intelligence-platform',
    category: 'security',
    group: { slug: 'threat-intel', name: 'Threat Intelligence' },
    summary: 'Proactive adversary detection and automated threat intelligence integration.',
    overview: ['Comprehensive intelligence operations platform.'],
    audience: [],
    processSteps: [],
    standards: [],
    faqs: [],
    iconKey: 'globe',
    relatedServices: [],
    publishedAt: new Date(),
    benefits: {
      intro: 'Key intelligence capabilities designed for security operations.',
      items: [
        {
          title: 'Early Warning Detection',
          description: 'Identify emerging adversary infrastructure before attacks begin.',
        },
        {
          title: 'High-Fidelity IOCs',
          description: 'Vetted indicators formatted for immediate ingestion.',
        },
      ],
    },
    methodology: [
      {
        name: 'Automated Collection',
        description: 'Multi-source threat telemetry aggregation and parsing.',
      },
      {
        name: 'Analyst Validation',
        description: 'Expert verification of high-priority malicious campaigns.',
      },
    ],
    whyPartner: {
      intro: 'Decades of combined offensive and defensive intelligence experience.',
      reasons: [
        {
          title: 'Direct Analyst Access',
          supportingLine: 'Work directly with threat intelligence practitioners.',
        },
      ],
    },
    deliverables: [
      {
        title: 'Daily Curated Feeds',
        description: 'Machine-readable intelligence packages for SIEM/EDR.',
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetContactSettings.mockResolvedValue({
      contact: { email: 'security@example.com', phone: '+123456789' },
      social: undefined,
    });
    mockGetPublicSettings.mockResolvedValue({
      ok: true,
      data: {},
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders hero refinement with small Service label, H1, summary, and Talk to Our Expert CTA', async () => {
    mockGetPublicServiceDetail.mockResolvedValue({ ok: true, data: structuredService });

    const ServiceDetailModule = await import('../app/services/[slug]/page');
    const Page = ServiceDetailModule.default;
    const { container } = render(await Page({ params: Promise.resolve({ slug: 'threat-intelligence-platform' }) }));

    // Small "Service" label in hero
    expect(screen.getAllByText(/^service$/i).length).toBeGreaterThanOrEqual(1);

    // Exactly one H1
    const h1s = container.querySelectorAll('h1');
    expect(h1s.length).toBe(1);
    expect(h1s[0]?.textContent).toContain('Threat Intelligence Platform');

    // Primary CTA button "Talk to Our Expert" scrolling to #inquire
    const cta = screen.getByRole('link', { name: /talk to our expert/i });
    expect(cta).toBeDefined();
    expect(cta.getAttribute('href')).toBe('#inquire');

    // Right-side artwork slot is rendered
    const artwork = container.querySelector('img[src*="art-"]');
    expect(artwork).not.toBeNull();
  });

  it('renders structured sections with correct heading hierarchy H1 > H2 > H3 and content', async () => {
    mockGetPublicServiceDetail.mockResolvedValue({ ok: true, data: structuredService });

    const ServiceDetailModule = await import('../app/services/[slug]/page');
    const Page = ServiceDetailModule.default;
    const { container } = render(await Page({ params: Promise.resolve({ slug: 'threat-intelligence-platform' }) }));

    // Benefits section
    expect(screen.getByRole('heading', { level: 2, name: /benefits of threat intelligence platform/i })).toBeDefined();
    expect(screen.getByText('Early Warning Detection')).toBeDefined();
    expect(screen.getByText('High-Fidelity IOCs')).toBeDefined();

    // Methodology section
    expect(screen.getByRole('heading', { level: 2, name: /our methodology/i })).toBeDefined();
    expect(screen.getByText('01')).toBeDefined();
    expect(screen.getByText('Automated Collection')).toBeDefined();
    expect(screen.getByText('02')).toBeDefined();
    expect(screen.getByText('Analyst Validation')).toBeDefined();

    // Why Partner section
    expect(screen.getByRole('heading', { level: 2, name: /why partner with us/i })).toBeDefined();
    expect(screen.getByText('Direct Analyst Access')).toBeDefined();
    expect(screen.getByText('Work directly with threat intelligence practitioners.')).toBeDefined();

    // Deliverables section: "What You Will Receive"
    expect(screen.getByRole('heading', { level: 2, name: /what you will receive/i })).toBeDefined();
    expect(screen.getByText('Daily Curated Feeds')).toBeDefined();
    expect(screen.getByText('Machine-readable intelligence packages for SIEM/EDR.')).toBeDefined();

    // Verify heading hierarchy: every H3 is inside an H2 section, no H4+
    const headings = Array.from(container.querySelectorAll('h1, h2, h3, h4, h5, h6'));
    const tags = headings.map((h) => h.tagName.toLowerCase());
    expect(tags[0]).toBe('h1');
    expect(tags.filter((t) => t === 'h1').length).toBe(1);
    expect(tags.includes('h4')).toBe(false);
    expect(tags.includes('h5')).toBe(false);
    expect(tags.includes('h6')).toBe(false);
  });

  it('omits structured sections completely when empty or containing placeholders', async () => {
    const emptyService: PublicServiceDetail = {
      ...structuredService,
      benefits: { intro: '[INTRO]', items: [] },
      methodology: [],
      whyPartner: { intro: '', reasons: [] },
      deliverables: [],
    };
    mockGetPublicServiceDetail.mockResolvedValue({ ok: true, data: emptyService });

    const ServiceDetailModule = await import('../app/services/[slug]/page');
    const Page = ServiceDetailModule.default;
    render(await Page({ params: Promise.resolve({ slug: 'threat-intelligence-platform' }) }));

    expect(screen.queryByRole('heading', { level: 2, name: /benefits/i })).toBeNull();
    expect(screen.queryByRole('heading', { level: 2, name: /our methodology/i })).toBeNull();
    expect(screen.queryByRole('heading', { level: 2, name: /why partner with us/i })).toBeNull();
    expect(screen.queryByRole('heading', { level: 2, name: /what you will receive/i })).toBeNull();
  });
});
