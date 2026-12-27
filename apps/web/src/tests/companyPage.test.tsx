/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { PublicTeamMember } from '@site/shared';

const mockGetCompanySettings = vi.fn();
const mockGetPublicTeamWithFallback = vi.fn();
const mockGetContactSettings = vi.fn();
const mockGetPublicFaqsWithFallback = vi.fn();

vi.mock('../lib/api', () => ({
  getCompanySettings: () => mockGetCompanySettings(),
  getPublicTeamWithFallback: () => mockGetPublicTeamWithFallback(),
  getContactSettings: () => mockGetContactSettings(),
  getPublicFaqsWithFallback: (scope: string) => mockGetPublicFaqsWithFallback(scope),
}));

describe('Item G: Company Page (/company)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCompanySettings.mockResolvedValue({
      story: {
        paragraphs: ['We are an engineering-driven consultancy focused on security and AI.'],
        facts: [{ label: 'Founded', value: '2024' }],
      },
      social: undefined,
    });
    mockGetContactSettings.mockResolvedValue({
      contact: { email: 'careers@example.com' },
      social: undefined,
    });
    mockGetPublicFaqsWithFallback.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
  });

  it('renders PageHeader with exactly one h1 and principles placeholders', async () => {
    mockGetPublicTeamWithFallback.mockResolvedValue([]);

    const CompanyModule = await import('../app/company/page');
    const Page = CompanyModule.default;

    const { container } = render(await Page());

    // Exactly one h1 (D6)
    const h1s = container.querySelectorAll('h1');
    expect(h1s.length).toBe(1);

    // Principles placeholders (D7)
    expect(screen.getByText('[PRINCIPLE_1_TITLE]')).toBeDefined();
    expect(screen.getByText('[PRINCIPLE_1_DESCRIPTION]')).toBeDefined();
    expect(screen.getByText('[PRINCIPLE_2_TITLE]')).toBeDefined();
    expect(screen.getByText('[PRINCIPLE_2_DESCRIPTION]')).toBeDefined();
    expect(screen.getByText('[PRINCIPLE_3_TITLE]')).toBeDefined();
    expect(screen.getByText('[PRINCIPLE_3_DESCRIPTION]')).toBeDefined();

    // Verify sections with ids team and careers exist (resolves footer anchors)
    expect(container.querySelector('#team')).not.toBeNull();
    expect(container.querySelector('#careers')).not.toBeNull();
  });

  it('renders Approach section (reusing ProcessSteps with #methodology and 4 steps) unchanged', async () => {
    mockGetPublicTeamWithFallback.mockResolvedValue([]);
    const CompanyModule = await import('../app/company/page');
    const Page = CompanyModule.default;
    const { container } = render(await Page());

    const methodology = container.querySelector('#methodology');
    expect(methodology).not.toBeNull();
    const lis = methodology?.querySelectorAll('ol > li');
    expect(lis?.length).toBe(4);
    expect(screen.getByText('Discovery & Scope')).toBeDefined();
  });

  it('shows honest empty-state sentence when team is empty (no fake people)', async () => {
    mockGetPublicTeamWithFallback.mockResolvedValue([]);

    const CompanyModule = await import('../app/company/page');
    const Page = CompanyModule.default;

    render(await Page());

    const emptyText = screen.getByText(/engineering team profiles will be published here/i);
    expect(emptyText).toBeDefined();
  });

  it('renders team cards when team members exist', async () => {
    const mockTeam: PublicTeamMember[] = [
      {
        id: '64d2e1a2f3b4c5d6e7f8a9b0',
        name: 'Dr. Jane Smith',
        roleTitle: 'Head of Security Research',
        bio: 'Over a decade of offensive security experience.',
        credentials: ['OSCP', 'OSCE'],
        initials: 'JS',
        order: 1,
      },
    ];
    mockGetPublicTeamWithFallback.mockResolvedValue(mockTeam);

    const CompanyModule = await import('../app/company/page');
    const Page = CompanyModule.default;

    render(await Page());

    expect(screen.getByText('Dr. Jane Smith')).toBeDefined();
    expect(screen.getByText('Head of Security Research')).toBeDefined();
    expect(screen.getByText('JS')).toBeDefined();
    expect(screen.getByText('OSCP')).toBeDefined();
  });

  it('renders mailto link ONLY when email is real, and never when bracketed placeholder (D7)', async () => {
    // Real email
    mockGetPublicTeamWithFallback.mockResolvedValue([]);
    mockGetContactSettings.mockResolvedValue({
      contact: { email: 'careers@example.com' },
    });

    const CompanyModule = await import('../app/company/page');
    const Page = CompanyModule.default;

    const { container: c1 } = render(await Page());
    const mailto = c1.querySelector('a[href^="mailto:"]');
    expect(mailto).not.toBeNull();
    expect(mailto?.getAttribute('href')).toBe('mailto:careers@example.com');

    cleanup();

    // Bracketed placeholder email
    mockGetContactSettings.mockResolvedValue({
      contact: { email: '[CONTACT_EMAIL]' },
    });

    const { container: c2 } = render(await Page());
    const mailto2 = c2.querySelector('a[href^="mailto:"]');
    expect(mailto2).toBeNull();
    expect(screen.getByText(/\[CAREERS_EMAIL\]|\[CONTACT_EMAIL\]/i)).toBeDefined();
  });

  it('includes internship welcome sentence in the careers section while preserving mailto behavior', async () => {
    mockGetPublicTeamWithFallback.mockResolvedValue([]);
    mockGetContactSettings.mockResolvedValue({
      contact: { email: 'careers@example.com' },
    });

    const CompanyModule = await import('../app/company/page');
    const Page = CompanyModule.default;

    const { container } = render(await Page());
    const careersSection = container.querySelector('#careers');
    expect(careersSection).not.toBeNull();
    expect(careersSection?.textContent).toContain(
      'We also welcome internship enquiries from students and early-career engineers.'
    );

    // Verify mailto behavior is unchanged
    const mailto = careersSection?.querySelector('a[href^="mailto:"]');
    expect(mailto).not.toBeNull();
    expect(mailto?.getAttribute('href')).toBe('mailto:careers@example.com');
  });
});

