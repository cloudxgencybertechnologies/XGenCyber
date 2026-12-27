/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ServiceHero } from '../components/services/detail/ServiceHero';
import { MethodologySection } from '../components/services/detail/MethodologySection';
import { AudienceSection } from '../components/services/detail/AudienceSection';
import { DeliverablesSection } from '../components/services/detail/DeliverablesSection';
import { InquirySection } from '../components/services/detail/InquirySection';

vi.mock('../components/ui/Container', () => ({
  Container: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <div className={className}>{children}</div>
  ),
}));

vi.mock('../components/form/LeadForm', () => ({
  LeadForm: () => <div data-testid="mock-lead-form">Mock Lead Form</div>,
}));

describe('Service Detail Visual Redesign Components (M12-16)', () => {
  describe('ServiceHero', () => {
    it('renders exact title textContent with last word accented when title has 2+ words', () => {
      const { container } = render(
        <ServiceHero
          title="Cloud Penetration Testing"
          category="security"
          groupName="Assessments"
          summary="Thorough technical review."
          iconKey="cloud"
        />,
      );

      const h1 = container.querySelector('h1');
      expect(h1).not.toBeNull();
      expect(h1?.textContent).toBe('Cloud Penetration Testing');

      const accentSpan = h1?.querySelector('span.font-serif.italic.text-red');
      expect(accentSpan).not.toBeNull();
      expect(accentSpan?.textContent).toBe('Testing');

      const heroCta = container.querySelector('header a[href="#inquire"]');
      expect(heroCta).not.toBeNull();
      expect(heroCta?.textContent).toContain('Talk to Our Expert');

      const img = container.querySelector('img');
      expect(img).not.toBeNull();
      expect(img?.getAttribute('src')).toMatch(/art-[a-z0-9-]+\.svg/);
      expect(img?.getAttribute('loading')).toBe('lazy');
    });

    it('renders exact title textContent without accent span when title is a single word', () => {
      const { container } = render(
        <ServiceHero
          title="Hardening"
          category="security"
          groupName="Assessments"
          summary="Infrastructure hardening."
          iconKey="shield"
        />,
      );

      const h1 = container.querySelector('h1');
      expect(h1).not.toBeNull();
      expect(h1?.textContent).toBe('Hardening');

      const accentSpan = h1?.querySelector('span.font-serif.italic.text-red');
      expect(accentSpan).toBeNull();
    });
  });

  describe('MethodologySection (StepCard 1-4 vs 5-6 steps)', () => {
    it('renders horizontal row with arrow connectors when steps count is 1 to 4', () => {
      const steps = [
        { name: 'Reconnaissance', description: 'Map the attack surface.' },
        { name: 'Vulnerability Analysis', description: 'Identify exploitable vectors.' },
        { name: 'Exploitation', description: 'Demonstrate real-world impact safely.' },
      ];

      const { container } = render(<MethodologySection steps={steps} />);

      const heading = screen.getByRole('heading', { level: 2, name: 'Our Methodology' });
      expect(heading).toBeDefined();

      const stepHeadings = container.querySelectorAll('h3');
      expect(stepHeadings.length).toBe(3);
      expect(stepHeadings[0]?.textContent).toBe('Reconnaissance');

      // 3 steps => 2 connectors between cards
      const connectors = container.querySelectorAll('.lucide-arrow-right');
      expect(connectors.length).toBe(2);
    });

    it('renders 3-column grid without arrow connectors when steps count is 5 or more', () => {
      const steps = [
        { name: 'Step 1', description: 'Desc 1' },
        { name: 'Step 2', description: 'Desc 2' },
        { name: 'Step 3', description: 'Desc 3' },
        { name: 'Step 4', description: 'Desc 4' },
        { name: 'Step 5', description: 'Desc 5' },
      ];

      const { container } = render(<MethodologySection steps={steps} />);

      const stepHeadings = container.querySelectorAll('h3');
      expect(stepHeadings.length).toBe(5);

      const connectors = container.querySelectorAll('.lucide-arrow-right');
      expect(connectors.length).toBe(0);

      const grid = container.querySelector('.lg\\:grid-cols-3');
      expect(grid).not.toBeNull();
    });
  });

  describe('AudienceSection', () => {
    it('handles 1, 2, 3, and 4 items with proper responsive width classes and silver-soft circles', () => {
      const items4 = [
        { title: 'Security Teams', text: 'Pre-release validation' },
        { title: 'Engineering Leads', text: 'Remediation support' },
        { title: 'Compliance Officers', text: 'Audit readiness' },
        { title: 'Executive Leaders', text: 'Risk quantification' },
      ];

      const { container, rerender } = render(<AudienceSection items={items4} />);

      expect(screen.getByRole('heading', { level: 2, name: 'Who This Is For' })).toBeDefined();
      let cards = container.querySelectorAll('.rounded-xl.bg-white.border.border-border');
      expect(cards.length).toBe(4);
      let grid = container.querySelector('.lg\\:grid-cols-4');
      expect(grid).not.toBeNull();

      // Test 3 items
      rerender(<AudienceSection items={items4.slice(0, 3)} />);
      cards = container.querySelectorAll('.rounded-xl.bg-white.border.border-border');
      expect(cards.length).toBe(3);
      grid = container.querySelector('.lg\\:grid-cols-3');
      expect(grid).not.toBeNull();

      // Test 2 items
      rerender(<AudienceSection items={items4.slice(0, 2)} />);
      cards = container.querySelectorAll('.rounded-xl.bg-white.border.border-border');
      expect(cards.length).toBe(2);
      grid = container.querySelector('.sm\\:grid-cols-2');
      expect(grid).not.toBeNull();

      // Test 1 item
      rerender(<AudienceSection items={items4.slice(0, 1)} />);
      cards = container.querySelectorAll('.rounded-xl.bg-white.border.border-border');
      expect(cards.length).toBe(1);
      grid = container.querySelector('.grid-cols-1.max-w-md');
      expect(grid).not.toBeNull();

      // Check silver-soft icon circle exists
      const iconCircles = container.querySelectorAll('.rounded-full.bg-silver-soft');
      expect(iconCircles.length).toBe(1);
    });
  });

  describe('DeliverablesSection', () => {
    it('renders compact horizontal tiles with neutral icons and h3 titles', () => {
      const items = [
        { title: 'Executive Summary', description: 'High-level business risk overview.' },
        { title: 'Technical Vulnerability Matrix', description: 'CVSS v3.1 scores and evidence.' },
        { title: 'Strategic Remediation Roadmap', description: 'Prioritized fixes with references.' },
      ];

      const { container } = render(<DeliverablesSection items={items} />);

      expect(screen.getByRole('heading', { level: 2, name: 'What You Will Receive' })).toBeDefined();

      const tiles = container.querySelectorAll('.rounded-xl.bg-white.border.border-border');
      expect(tiles.length).toBe(3);

      for (const tile of tiles) {
        // Compact horizontal layout: flex items-start gap-4 with icon on the left
        expect(tile.className).toContain('flex');
        expect(tile.className).toContain('items-start');
        expect(tile.className).toContain('gap-4');

        const iconContainer = tile.querySelector('.rounded-lg.bg-silver-soft');
        expect(iconContainer).not.toBeNull();
      }

      const headings = container.querySelectorAll('h3');
      expect(headings.length).toBe(3);
      expect(headings[0]?.textContent).toBe('Executive Summary');
    });
  });

  describe('InquirySection (Contact Band)', () => {
    it('renders contact band with honest copy and no unverified claims', () => {
      const { container } = render(
        <InquirySection
          serviceSlug="cloud-pentest"
          serviceTitle="Cloud Penetration Testing"
          serviceCategory="security"
          contactEmail="security@example.com"
          siteKey="mock-turnstile-key"
        />,
      );

      const section = container.querySelector('#inquire');
      expect(section).not.toBeNull();

      const heading = screen.getByRole('heading', { level: 2, name: 'Request a Scoping Call' });
      expect(heading.id).toBe('inquire-heading');

      // Subtext contains honest scope/parameters copy
      expect(
        screen.getByText('Discuss timeline and engagement parameters for Cloud Penetration Testing.'),
      ).toBeDefined();

      // Prohibit unverified claims
      const forbiddenClaims = [
        'Fast response',
        'Expert advice',
        'No obligation',
        'Dedicated account manager',
        'senior practitioners',
        '24/7',
        'Instant quote',
      ];
      for (const claim of forbiddenClaims) {
        expect(container.textContent?.toLowerCase()).not.toContain(claim.toLowerCase());
      }

      // Assert LeadForm is rendered
      expect(screen.getByTestId('mock-lead-form')).toBeDefined();
    });
  });
});
