/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { PublicServiceDetail } from '@site/shared';
import { WhyPartnerSection } from '../components/services/detail/WhyPartnerSection';
import { FALLBACK_HOME_TRUST_ITEMS } from '../lib/fallbacks';

const mockNotFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});

vi.mock('next/navigation', () => ({
  notFound: () => mockNotFound(),
}));

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => ({
    get: (name: string) => (name === 'x-nonce' ? 'test-nonce' : null),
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

const minimalService: PublicServiceDetail = {
  title: 'Cloud Penetration Testing',
  slug: 'cloud-penetration-testing',
  category: 'security',
  group: { slug: 'assessments', name: 'Assessments' },
  summary: 'Cloud security posture and infrastructure testing.',
  overview: ['Validating cloud infrastructure against threat vectors.'],
  audience: [],
  deliverables: [],
  processSteps: [],
  standards: [],
  faqs: [],
  iconKey: 'cloud',
  relatedServices: [],
  seo: { title: 'Cloud Pentest', description: 'Testing cloud infrastructure' },
  publishedAt: new Date(),
};

describe('M11-5 Amendment 2: WhyPartnerSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetContactSettings.mockResolvedValue({
      contact: { email: 'sec@example.com' },
    });
    mockGetPublicServiceDetail.mockResolvedValue({ ok: true, data: minimalService });
  });

  afterEach(() => {
    cleanup();
  });

  describe('Component unit tests', () => {
    it('returns null when trustItems is empty or has fewer than 2 items', () => {
      const { container: emptyContainer } = render(<WhyPartnerSection trustItems={[]} />);
      expect(emptyContainer.firstChild).toBeNull();

      const { container: oneItemContainer } = render(
        <WhyPartnerSection trustItems={['Single credential item']} />,
      );
      expect(oneItemContainer.firstChild).toBeNull();
    });

    it('renders heading and items when trustItems has 2 or more real items', () => {
      const items = ['Certified CREST & OSCP Practitioners', 'Actionable remediation roadmaps'];
      render(<WhyPartnerSection trustItems={items} />);

      expect(screen.getByRole('heading', { name: 'Why Organizations Partner With Us' })).toBeDefined();
      expect(screen.getByText('Certified CREST & OSCP Practitioners')).toBeDefined();
      expect(screen.getByText('Actionable remediation roadmaps')).toBeDefined();
    });
  });

  describe('Page integration with GET /api/v1/public/settings', () => {
    async function renderPage() {
      const PageModule = await import('../app/services/[slug]/page');
      const Page = PageModule.default;
      return render(await Page({ params: Promise.resolve({ slug: 'cloud-penetration-testing' }) }));
    }

    it('hides the section when settings key returns 404 (absent data or not_found reason)', async () => {
      // Unsaved settings key returns empty data or 404
      mockGetPublicSettings.mockResolvedValue({ ok: true, data: {} });
      await renderPage();
      expect(screen.queryByRole('heading', { name: 'Why Organizations Partner With Us' })).toBeNull();

      cleanup();
      mockGetPublicSettings.mockResolvedValue({ ok: false, reason: 'not_found' });
      await renderPage();
      expect(screen.queryByRole('heading', { name: 'Why Organizations Partner With Us' })).toBeNull();
    });

    it('hides the section when settings API fails (API down / unavailable)', async () => {
      mockGetPublicSettings.mockResolvedValue({ ok: false, reason: 'unavailable' });
      await renderPage();
      expect(screen.queryByRole('heading', { name: 'Why Organizations Partner With Us' })).toBeNull();
    });

    it('never uses fallback data from lib/fallbacks.ts', async () => {
      // Even if fallback items exist, API down should not show them
      mockGetPublicSettings.mockResolvedValue({ ok: false, reason: 'unavailable' });
      await renderPage();

      for (const fallbackItem of FALLBACK_HOME_TRUST_ITEMS) {
        expect(screen.queryByText(fallbackItem)).toBeNull();
      }
    });

    it('hides the section when API returns only 1 real item (< 2 threshold)', async () => {
      mockGetPublicSettings.mockResolvedValue({
        ok: true,
        data: { 'home.trustItems': ['Only one real credential item'] },
      });
      await renderPage();
      expect(screen.queryByRole('heading', { name: 'Why Organizations Partner With Us' })).toBeNull();
    });

    it('renders the section when API returns 2 or more real items', async () => {
      mockGetPublicSettings.mockResolvedValue({
        ok: true,
        data: {
          'home.trustItems': [
            'Certified CREST & OSCP Practitioners',
            'Actionable remediation roadmaps',
          ],
        },
      });
      await renderPage();
      expect(screen.getByRole('heading', { name: 'Why Organizations Partner With Us' })).toBeDefined();
      expect(screen.getByText('Certified CREST & OSCP Practitioners')).toBeDefined();
      expect(screen.getByText('Actionable remediation roadmaps')).toBeDefined();
    });

    it('filters out bracket placeholders and hides section if remaining real items < 2', async () => {
      mockGetPublicSettings.mockResolvedValue({
        ok: true,
        data: {
          'home.trustItems': [
            '[TO BE WRITTEN BY OWNER]',
            'Legitimate security credential',
            '[COMPANY_NAME] verified partner',
          ],
        },
      });
      await renderPage();
      // Only 1 real item remained after filtering bracket placeholders, so section hides
      expect(screen.queryByRole('heading', { name: 'Why Organizations Partner With Us' })).toBeNull();
      expect(screen.queryByText(/Legitimate security credential/)).toBeNull();
    });

    it('filters out bracket placeholders and renders section when >= 2 real items remain', async () => {
      mockGetPublicSettings.mockResolvedValue({
        ok: true,
        data: {
          'home.trustItems': [
            'Certified CREST Practitioners',
            '[TO BE WRITTEN]',
            'Actionable remediation roadmaps',
          ],
        },
      });
      await renderPage();
      expect(screen.getByRole('heading', { name: 'Why Organizations Partner With Us' })).toBeDefined();
      expect(screen.getByText('Certified CREST Practitioners')).toBeDefined();
      expect(screen.getByText('Actionable remediation roadmaps')).toBeDefined();
      expect(screen.queryByText(/TO BE WRITTEN/)).toBeNull();
    });
  });
});
