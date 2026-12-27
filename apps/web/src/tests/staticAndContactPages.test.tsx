/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { PublicServiceCard } from '@site/shared';

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => ({
    get: (name: string) => (name === 'x-nonce' ? 'test-mock-nonce-789' : null),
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
    PRIVACY_POLICY_VERSION: '2026-10-v1',
  },
}));

const mockGetPublicServices = vi.fn();
const mockGetContactSettings = vi.fn();
const mockGetPublicFaqsWithFallback = vi.fn();
const mockGetCompanySettings = vi.fn();
const mockGetPublicTeamWithFallback = vi.fn();
const mockGetPublicGroupsWithFallback = vi.fn();
const mockGetPublicServicesWithFallback = vi.fn();

vi.mock('../lib/api', () => ({
  getPublicServices: () => mockGetPublicServices(),
  getContactSettings: () => mockGetContactSettings(),
  getPublicFaqsWithFallback: (scope: string) => mockGetPublicFaqsWithFallback(scope),
  getCompanySettings: () => mockGetCompanySettings(),
  getPublicTeamWithFallback: () => mockGetPublicTeamWithFallback(),
  getPublicGroupsWithFallback: () => mockGetPublicGroupsWithFallback(),
  getPublicServicesWithFallback: () => mockGetPublicServicesWithFallback(),
}));

describe('Item H: Contact, Resources, Privacy, Terms Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPublicServices.mockResolvedValue({
      ok: true,
      data: [
        {
          title: 'Penetration Testing',
          slug: 'penetration-testing',
          category: 'security',
          group: { slug: 'assessments', name: 'Assessments' },
          summary: 'Penetration testing summary',
          iconKey: 'scan-search',
          order: 1,
        },
      ] as PublicServiceCard[],
    });
    mockGetContactSettings.mockResolvedValue({
      contact: {
        email: 'inquiries@example.com',
        phone: '+1 555 123 4567',
        address: '123 Tech Square',
        hours: 'Monday - Friday, 9am - 5pm UTC',
      },
      social: undefined,
    });
    mockGetPublicFaqsWithFallback.mockResolvedValue([]);
    mockGetCompanySettings.mockResolvedValue({
      story: { paragraphs: [], facts: [] },
      social: undefined,
    });
    mockGetPublicTeamWithFallback.mockResolvedValue([]);
    mockGetPublicGroupsWithFallback.mockResolvedValue([]);
    mockGetPublicServicesWithFallback.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
  });

  describe('/contact page', () => {
    it('renders PageHeader with one h1, LeadForm, contact details, 3-step list, and Turnstile script', async () => {
      const ContactModule = await import('../app/contact/page');
      const Page = ContactModule.default;

      const { container } = render(
        await Page({ searchParams: Promise.resolve({}) })
      );

      // One h1
      expect(container.querySelectorAll('h1').length).toBe(1);

      // Contact details
      expect(screen.getByText('inquiries@example.com')).toBeDefined();
      expect(screen.getByText('+1 555 123 4567')).toBeDefined();
      expect(screen.getByText('123 Tech Square')).toBeDefined();

      // Real email is mailto link
      const mailto = container.querySelector('a[href="mailto:inquiries@example.com"]');
      expect(mailto).not.toBeNull();

      // What happens next: 3 steps without timings
      expect(screen.getByText('Review')).toBeDefined();
      expect(screen.getByText('Conversation')).toBeDefined();
      expect(screen.getByText('Proposal')).toBeDefined();

      // Turnstile script tag rendered with nonce
      const scriptTag =
        document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]') ||
        container.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
      expect(scriptTag).not.toBeNull();
      expect(scriptTag?.getAttribute('nonce')).toBe('test-mock-nonce-789');
    });

    it('prefills service when ?service=<slug> matches a published service', async () => {
      const ContactModule = await import('../app/contact/page');
      const Page = ContactModule.default;

      render(
        await Page({
          searchParams: Promise.resolve({ service: 'penetration-testing' }),
        })
      );

      const select = screen.getByLabelText(/Specific Service/i) as HTMLSelectElement;
      expect(select.value).toBe('penetration-testing');
    });

    it('ignores ?service=<slug> when slug does not exist in published list', async () => {
      const ContactModule = await import('../app/contact/page');
      const Page = ContactModule.default;

      render(
        await Page({
          searchParams: Promise.resolve({ service: 'non-existent-service' }),
        })
      );

      const select = screen.getByLabelText(/Specific Service/i) as HTMLSelectElement;
      expect(select.value).toBe('');
    });

    it('renders NO mailto or tel links when contact values contain bracket placeholders (D7)', async () => {
      mockGetContactSettings.mockResolvedValue({
        contact: {
          email: '[CONTACT_EMAIL]',
          phone: '[CONTACT_PHONE]',
          address: '[CONTACT_ADDRESS]',
          hours: '[CONTACT_HOURS]',
        },
        social: undefined,
      });

      const ContactModule = await import('../app/contact/page');
      const Page = ContactModule.default;

      const { container } = render(
        await Page({ searchParams: Promise.resolve({}) })
      );

      const mailto = container.querySelector('a[href^="mailto:"]');
      const tel = container.querySelector('a[href^="tel:"]');

      expect(mailto).toBeNull();
      expect(tel).toBeNull();

      expect(screen.getByText('[CONTACT_EMAIL]')).toBeDefined();
      expect(screen.getByText('[CONTACT_PHONE]')).toBeDefined();
    });
  });

  describe('/resources page', () => {
    it('renders PageHeader, coming soon notice, button to /contact, and noindex robots', async () => {
      const ResourcesModule = await import('../app/resources/page');
      const Page = ResourcesModule.default;

      const { container } = render(await Page());

      expect(container.querySelectorAll('h1').length).toBe(1);
      expect(screen.getByText(/coming soon/i)).toBeDefined();

      const contactBtn = screen.getByRole('link', { name: /Request a Consultation|Contact/i });
      expect(contactBtn.getAttribute('href')).toBe('/contact');

      // Metadata sets robots noindex (D5)
      expect(ResourcesModule.metadata.robots).toEqual({ index: false, follow: false });
    });
  });

  describe('/privacy page', () => {
    it('renders DRAFT banner, policy version, Turnstile third-party statement, and noindex robots (D5, D8)', async () => {
      const PrivacyModule = await import('../app/privacy/page');
      const Page = PrivacyModule.default;

      render(await Page());

      expect(screen.getByText(/DRAFT: pending legal review/i)).toBeDefined();
      expect(screen.getByText(/Policy version:\s*2026-10-v1/i)).toBeDefined();
      expect(screen.getByText(/Cloudflare Turnstile/i)).toBeDefined();

      expect(PrivacyModule.metadata.robots).toEqual({ index: false, follow: false });
    });
  });

  describe('/terms page', () => {
    it('renders DRAFT banner, placeholders, and noindex robots (D5, D8)', async () => {
      const TermsModule = await import('../app/terms/page');
      const Page = TermsModule.default;

      render(await Page());

      expect(screen.getByText(/DRAFT: pending legal review/i)).toBeDefined();
      expect(TermsModule.metadata.robots).toEqual({ index: false, follow: false });
    });
  });

  describe('Turnstile script tag presence and absence', () => {
    it('renders Turnstile script tag on /contact with src, async, defer, and nonce from headers()', async () => {
      const ContactModule = await import('../app/contact/page');
      const Page = ContactModule.default;

      const { container } = render(
        await Page({ searchParams: Promise.resolve({}) })
      );

      const scriptTag =
        document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]') ||
        container.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
      expect(scriptTag).not.toBeNull();
      expect(scriptTag?.getAttribute('src')).toBe(
        'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      );
      expect(scriptTag?.getAttribute('nonce')).toBe('test-mock-nonce-789');
      expect(scriptTag?.hasAttribute('async')).toBe(true);
      expect(scriptTag?.hasAttribute('defer')).toBe(true);
    });

    it('asserts Turnstile script tag is ABSENT from /company, /privacy, /terms, /resources and /services', async () => {
      // 1. /company
      const CompanyModule = await import('../app/company/page');
      const { container: cCompany } = render(await CompanyModule.default());
      expect(cCompany.querySelector('script[src*="challenges.cloudflare.com"]')).toBeNull();
      cleanup();

      // 2. /privacy
      const PrivacyModule = await import('../app/privacy/page');
      const { container: cPrivacy } = render(await PrivacyModule.default());
      expect(cPrivacy.querySelector('script[src*="challenges.cloudflare.com"]')).toBeNull();
      cleanup();

      // 3. /terms
      const TermsModule = await import('../app/terms/page');
      const { container: cTerms } = render(await TermsModule.default());
      expect(cTerms.querySelector('script[src*="challenges.cloudflare.com"]')).toBeNull();
      cleanup();

      // 4. /resources
      const ResourcesModule = await import('../app/resources/page');
      const { container: cResources } = render(await ResourcesModule.default());
      expect(cResources.querySelector('script[src*="challenges.cloudflare.com"]')).toBeNull();
      cleanup();

      // 5. /services
      const ServicesModule = await import('../app/services/page');
      const { container: cServices } = render(await ServicesModule.default());
      expect(cServices.querySelector('script[src*="challenges.cloudflare.com"]')).toBeNull();
      cleanup();
    });
  });

  describe('Exactly one h1 per page assertion (D6)', () => {
    it('verifies that each rendered page contains exactly one h1 element', async () => {
      // 1. /contact
      const ContactModule = await import('../app/contact/page');
      const { container: cContact } = render(
        await ContactModule.default({ searchParams: Promise.resolve({}) })
      );
      expect(cContact.querySelectorAll('h1').length).toBe(1);
      cleanup();

      // 2. /resources
      const ResourcesModule = await import('../app/resources/page');
      const { container: cResources } = render(await ResourcesModule.default());
      expect(cResources.querySelectorAll('h1').length).toBe(1);
      cleanup();

      // 3. /privacy
      const PrivacyModule = await import('../app/privacy/page');
      const { container: cPrivacy } = render(await PrivacyModule.default());
      expect(cPrivacy.querySelectorAll('h1').length).toBe(1);
      cleanup();

      // 4. /terms
      const TermsModule = await import('../app/terms/page');
      const { container: cTerms } = render(await TermsModule.default());
      expect(cTerms.querySelectorAll('h1').length).toBe(1);
      cleanup();

      // 5. /company
      const CompanyModule = await import('../app/company/page');
      const { container: cCompany } = render(await CompanyModule.default());
      expect(cCompany.querySelectorAll('h1').length).toBe(1);
      cleanup();

      // 6. /services
      const ServicesModule = await import('../app/services/page');
      const { container: cServices } = render(await ServicesModule.default());
      expect(cServices.querySelectorAll('h1').length).toBe(1);
      cleanup();
    });

    it('asserts that PageHeader h1 text contains exact string and no literal &amp;', async () => {
      // 1. /contact: exactly "Contact & Scoping Inquiries"
      const ContactModule = await import('../app/contact/page');
      const { container: cContact } = render(
        await ContactModule.default({ searchParams: Promise.resolve({}) })
      );
      const contactH1 = cContact.querySelector('h1');
      expect(contactH1?.textContent?.trim()).toBe('Contact & Scoping Inquiries');
      expect(contactH1?.textContent?.includes('&amp;')).toBe(false);
      cleanup();

      // 2. /resources: exactly "Technical Resources & Publications", eyebrow "RESEARCH & GUIDES"
      const ResourcesModule = await import('../app/resources/page');
      const { container: cResources } = render(await ResourcesModule.default());
      const resourcesH1 = cResources.querySelector('h1');
      expect(resourcesH1?.textContent?.trim()).toBe('Technical Resources & Publications');
      expect(resourcesH1?.textContent?.includes('&amp;')).toBe(false);
      expect(cResources.querySelector('header p')?.textContent?.trim()).toBe('RESEARCH & GUIDES');
      cleanup();

      // 3. /company: exactly "Engineering Integrity & Precision", eyebrow "ABOUT US"
      const CompanyModule = await import('../app/company/page');
      const { container: cCompany } = render(await CompanyModule.default());
      const companyH1 = cCompany.querySelector('h1');
      expect(companyH1?.textContent?.trim()).toBe('Engineering Integrity & Precision');
      expect(companyH1?.textContent?.includes('&amp;')).toBe(false);
      expect(cCompany.querySelector('header p')?.textContent?.trim()).toBe('ABOUT US');
      cleanup();

      // 4. /services: exactly "Specialized Services & Engineering", eyebrow "CAPABILITIES & PRACTICES"
      const ServicesModule = await import('../app/services/page');
      const { container: cServices } = render(await ServicesModule.default());
      const servicesH1 = cServices.querySelector('h1');
      expect(servicesH1?.textContent?.trim()).toBe('Specialized Services & Engineering');
      expect(servicesH1?.textContent?.includes('&amp;')).toBe(false);
      expect(cServices.querySelector('header p')?.textContent?.trim()).toBe('CAPABILITIES & PRACTICES');
      cleanup();
    });
  });
});
