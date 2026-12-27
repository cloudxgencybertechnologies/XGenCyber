/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { PublicServiceDetail } from '@site/shared';
import { ServiceSidebarCard } from '../components/services/detail/ServiceSidebarCard';

const mockNotFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});

vi.mock('next/navigation', () => ({
  notFound: () => mockNotFound(),
}));

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => ({
    get: (name: string) => (name === 'x-nonce' ? 'test-mock-nonce-456' : null),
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

describe('/services/[slug] detail page', () => {
  const validService: PublicServiceDetail = {
    title: 'Web Application Pentest',
    slug: 'web-app-pentest',
    category: 'security',
    group: { slug: 'assessments', name: 'Assessments' },
    summary: 'Deep-dive security assessment of web applications and APIs.',
    overview: [
      'Our engineers simulate real-world attacks to identify security flaws.',
      'Every finding includes reproduction steps and remediation guidance.',
    ],
    audience: [{ title: 'Security Teams', text: 'Validating controls before major releases.' }],
    deliverables: ['Detailed technical report with CVSS ratings', 'Executive risk summary'],
    processSteps: [
      { title: 'Reconnaissance', text: 'Mapping the attack surface and exposed endpoints.' },
      { title: 'Exploitation', text: 'Safe demonstration of potential impact.' },
    ],
    standards: ['OWASP Top 10', 'ASVS 4.0'],
    faqs: [{ question: 'How long does an assessment take?', answer: 'Typically 1-2 weeks depending on scope.' }],
    iconKey: 'globe',
    relatedServices: [
      {
        title: 'Cloud Security',
        slug: 'cloud-security',
        category: 'security',
        group: { slug: 'assessments', name: 'Assessments' },
        summary: 'Cloud security audit.',
        iconKey: 'cloud',
        order: 2,
      },
    ],
    seo: {
      title: 'Web Application Penetration Testing',
      description: 'Targeted offensive security testing for web applications and APIs.',
    },
    publishedAt: new Date(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetContactSettings.mockResolvedValue({
      contact: { email: 'security@example.com', phone: '+123456789' },
      social: undefined,
    });
    mockGetPublicSettings.mockResolvedValue({
      ok: true,
      data: {
        'home.trustItems': [
          'Certified CREST & OSCP Practitioners',
          'Actionable remediation roadmaps',
        ],
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders all sections and breadcrumbs with exactly one h1 and lockedService quote form', async () => {
    mockGetPublicServiceDetail.mockResolvedValue({ ok: true, data: validService });

    const ServiceDetailModule = await import('../app/services/[slug]/page');
    const Page = ServiceDetailModule.default;

    const { container } = render(await Page({ params: Promise.resolve({ slug: 'web-app-pentest' }) }));

    const h1s = container.querySelectorAll('h1');
    expect(h1s.length).toBe(1);
    expect(h1s[0]?.textContent).toContain('Web Application Pentest');

    const breadcrumbNav = screen.getByRole('navigation', { name: /breadcrumb/i });
    expect(breadcrumbNav).toBeDefined();
    const currentBreadcrumb = breadcrumbNav.querySelector('[aria-current="page"]');
    expect(currentBreadcrumb?.textContent).toBe('Web Application Pentest');

    // Breadcrumb group crumb is rendered as text without href (Amendment 1)
    const breadcrumbLinks = Array.from(breadcrumbNav.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(breadcrumbLinks).toContain('/');
    expect(breadcrumbLinks).toContain('/services');
    expect(breadcrumbLinks.some((href) => href?.includes('/assessments'))).toBe(false);

    expect(screen.getAllByText(/Cybersecurity/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Deep-dive security assessment/i)).toBeDefined();
    expect(screen.getByText(/Our engineers simulate real-world attacks/i)).toBeDefined();
    expect(screen.getByText('Security Teams')).toBeDefined();
    expect(screen.getByText('Detailed technical report with CVSS ratings')).toBeDefined();
    expect(screen.getByText('Reconnaissance')).toBeDefined();
    expect(screen.getByText('OWASP Top 10')).toBeDefined();
    expect(screen.getByText('How long does an assessment take?')).toBeDefined();
    expect(screen.getByText('Cloud Security')).toBeDefined();

    expect(screen.getByTestId('locked-service').textContent).toBe('Web Application Pentest');

    const scriptTag =
      document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]') ||
      container.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
    expect(scriptTag).not.toBeNull();
    expect(scriptTag?.getAttribute('nonce')).toBe('test-mock-nonce-456');

    const images = Array.from(container.querySelectorAll('img'));
    expect(images.length).toBeGreaterThan(0);
    for (const img of images) {
      expect(img.getAttribute('src')).toMatch(/art-[a-z0-9-]+\.svg/);
    }
  });

  it('omits optional sections when their arrays are empty or contain only placeholders', async () => {
    const emptyService: PublicServiceDetail = {
      ...validService,
      overview: ['[TO BE WRITTEN BY OWNER]'],
      audience: [{ title: '[AUDIENCE TITLE]', text: 'Validating controls.' }],
      deliverables: ['[DELIVERABLE 1]', '[DELIVERABLE 2]'],
      processSteps: [{ title: 'Step 1', text: '[STEP DETAILS]' }],
      standards: ['[STANDARD]'],
      faqs: [{ question: '[QUESTION]', answer: '[ANSWER]' }],
      relatedServices: [],
    };
    mockGetPublicServiceDetail.mockResolvedValue({ ok: true, data: emptyService });

    const ServiceDetailModule = await import('../app/services/[slug]/page');
    const Page = ServiceDetailModule.default;

    const { container } = render(await Page({ params: Promise.resolve({ slug: 'web-app-pentest' }) }));

    expect(screen.queryByText(/TO BE WRITTEN/i)).toBeNull();
    expect(screen.queryByText(/AUDIENCE TITLE/i)).toBeNull();
    expect(screen.queryByText(/DELIVERABLE/i)).toBeNull();
    expect(screen.queryByText(/STEP DETAILS/i)).toBeNull();
    expect(screen.queryByText(/STANDARD/i)).toBeNull();
    expect(screen.queryByText(/QUESTION/i)).toBeNull();
    expect(container.querySelectorAll('h1').length).toBe(1);
    expect(screen.getByTestId('locked-service')).toBeDefined();
  });

  it('calls notFound() when slug is not found (reason: not_found)', async () => {
    mockGetPublicServiceDetail.mockResolvedValue({ ok: false, reason: 'not_found' });
    const ServiceDetailModule = await import('../app/services/[slug]/page');
    const Page = ServiceDetailModule.default;

    await expect(Page({ params: Promise.resolve({ slug: 'unknown-slug' }) })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mockNotFound).toHaveBeenCalled();
  });

  it('throws a plain Error when API is unavailable (reason: unavailable, D3)', async () => {
    mockGetPublicServiceDetail.mockResolvedValue({ ok: false, reason: 'unavailable' });
    const ServiceDetailModule = await import('../app/services/[slug]/page');
    const Page = ServiceDetailModule.default;

    await expect(Page({ params: Promise.resolve({ slug: 'some-slug' }) })).rejects.toThrow();
    expect(mockNotFound).not.toHaveBeenCalled();
  });

  it('generateMetadata returns canonical, title, and description from seo fields', async () => {
    mockGetPublicServiceDetail.mockResolvedValue({ ok: true, data: validService });
    const ServiceDetailModule = await import('../app/services/[slug]/page');
    const meta = await ServiceDetailModule.generateMetadata({
      params: Promise.resolve({ slug: 'web-app-pentest' }),
    });

    expect(meta.title).toBe('Web Application Penetration Testing');
    expect(meta.description).toBe('Targeted offensive security testing for web applications and APIs.');
    expect(meta.alternates?.canonical).toContain('/services/web-app-pentest');
    expect(meta.robots).toBeUndefined();
  });

  it('generateMetadata sets robots noindex when overview is placeholder-only (Amendment 6)', async () => {
    const placeholderService: PublicServiceDetail = {
      ...validService,
      overview: ['[TO BE WRITTEN BY OWNER]'],
    };
    mockGetPublicServiceDetail.mockResolvedValue({ ok: true, data: placeholderService });
    const ServiceDetailModule = await import('../app/services/[slug]/page');
    const meta = await ServiceDetailModule.generateMetadata({
      params: Promise.resolve({ slug: 'web-app-pentest' }),
    });

    expect(meta.robots).toEqual({ index: false, follow: false });
  });

  it('verifies strict heading hierarchy on service detail page: h1 -> h2 sections -> h3 inside cards/steps with no skips', async () => {
    mockGetPublicServiceDetail.mockResolvedValue({ ok: true, data: validService });
    const ServiceDetailModule = await import('../app/services/[slug]/page');
    const Page = ServiceDetailModule.default;

    const { container } = render(await Page({ params: Promise.resolve({ slug: 'web-app-pentest' }) }));

    const h1List = container.querySelectorAll('h1');
    expect(h1List.length).toBe(1);
    expect(h1List[0]?.textContent).toBe(validService.title);

    const allHeadings = Array.from(container.querySelectorAll('h1, h2, h3, h4, h5, h6'));
    expect(allHeadings.length).toBeGreaterThan(3);

    const deepHeadings = container.querySelectorAll('h4, h5, h6');
    expect(deepHeadings.length).toBe(0);

    let currentLevel = 0;
    for (const h of allHeadings) {
      const level = parseInt(h.tagName.substring(1), 10);
      if (currentLevel === 0) {
        expect(level).toBe(1);
      } else {
        expect(level - currentLevel).toBeLessThanOrEqual(1);
      }
      currentLevel = level;
    }
  });

  it('renders friendly ServiceDetailError boundary with no stack trace leakage', async () => {
    const ErrorBoundaryModule = await import('../app/services/[slug]/error');
    const ServiceDetailError = ErrorBoundaryModule.default;

    const mockReset = vi.fn();
    const testError = new Error('Database connection failed') as Error & { digest?: string };
    testError.digest = 'ERR_DIGEST_98765';

    const { container } = render(<ServiceDetailError error={testError} reset={mockReset} />);

    expect(screen.getByText('Service temporarily unavailable')).toBeDefined();
    expect(container.innerHTML.includes('Database connection failed')).toBe(false);
    expect(container.innerHTML.includes('ERR_DIGEST_98765')).toBe(false);

    const retryBtn = screen.getByRole('button', { name: 'Try Again' });
    retryBtn.click();
    expect(mockReset).toHaveBeenCalledTimes(1);
  });

  it('renders ServiceSidebarCard with honest copy and asserts unverified senior claim is absent', () => {
    const { container } = render(
      <ServiceSidebarCard
        title="Web Application Pentest"
        summary="Deep-dive security assessment of web applications and APIs."
      />
    );

    expect(
      screen.getByText('Tell us what you need for Web Application Pentest. We reply by email to agree a scope.')
    ).toBeDefined();
    expect(container.textContent).not.toContain('Get direct access to senior practitioners');
    expect(container.textContent).not.toContain('senior practitioners');
  });
});

