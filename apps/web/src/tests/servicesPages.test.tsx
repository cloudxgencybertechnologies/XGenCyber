/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { PublicServiceCard, PublicServiceGroup } from '@site/shared';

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

// Mock api methods
const mockGetPublicGroupsWithFallback = vi.fn();
const mockGetPublicServices = vi.fn();
const mockGetPublicServicesWithFallback = vi.fn();
const mockGetPublicServiceDetail = vi.fn();
const mockGetContactSettings = vi.fn();
const mockGetPublicSettings = vi.fn();

vi.mock('../lib/api', () => ({
  getPublicGroupsWithFallback: () => mockGetPublicGroupsWithFallback(),
  getPublicServices: () => mockGetPublicServices(),
  getPublicServicesWithFallback: () => mockGetPublicServicesWithFallback(),
  getPublicServiceDetail: (slug: string) => mockGetPublicServiceDetail(slug),
  getContactSettings: () => mockGetContactSettings(),
  getPublicSettings: () => mockGetPublicSettings(),
}));

describe('Item F: Services Pages (/services and /services/[slug])', () => {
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

  describe('/services overview page', () => {
    it('renders PageHeader with exactly one h1 and service cards grouped by category, omitting empty groups', async () => {
      const mockGroups: PublicServiceGroup[] = [
        { slug: 'assessments', name: 'Assessments', category: 'security', order: 1 },
        { slug: 'empty-group', name: 'Empty Group', category: 'security', order: 2 },
        { slug: 'ai-agents', name: 'AI Agents', category: 'ai', order: 1 },
      ];

      const mockServices: PublicServiceCard[] = [
        {
          title: 'Penetration Testing',
          slug: 'penetration-testing',
          category: 'security',
          group: { slug: 'assessments', name: 'Assessments' },
          summary: 'Comprehensive vulnerability and penetration testing.',
          iconKey: 'scan-search',
          order: 1,
        },
        {
          title: 'Custom Voice Agent',
          slug: 'custom-voice-agent',
          category: 'ai',
          group: { slug: 'ai-agents', name: 'AI Agents' },
          summary: 'Engineered conversational agent.',
          iconKey: 'bot',
          order: 1,
        },
      ];

      mockGetPublicGroupsWithFallback.mockResolvedValue(mockGroups);
      mockGetPublicServices.mockResolvedValue({ ok: true, data: mockServices });

      // Dynamic import to allow test failure before file existence
      const ServicesModule = await import('../app/services/page');
      const Page = ServicesModule.default;

      const { container } = render(await Page());

      // Exactly one h1 on the page (D6)
      const h1s = container.querySelectorAll('h1');
      expect(h1s.length).toBe(1);
      expect(h1s[0]?.textContent).toContain('Services');

      // Both categories rendered as h2
      const h2s = Array.from(container.querySelectorAll('h2')).map((h) => h.textContent);
      expect(h2s.some((t) => t?.includes('Cybersecurity'))).toBe(true);
      expect(h2s.some((t) => t?.includes('AI Solutions'))).toBe(true);

      // Groups rendered: Assessments and AI Agents, but NOT Empty Group
      expect(screen.getByRole('heading', { name: /Assessments/i })).toBeDefined();
      expect(screen.getByRole('heading', { name: /AI Agents/i })).toBeDefined();
      expect(screen.queryByRole('heading', { name: /Empty Group/i })).toBeNull();

      // Cards link to /services/<slug>
      expect(screen.getByText('Penetration Testing')).toBeDefined();
      expect(screen.getByText('Custom Voice Agent')).toBeDefined();
      const links = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'));
      expect(links).toContain('/services/penetration-testing');
      expect(links).toContain('/services/custom-voice-agent');
    });
  });
});

