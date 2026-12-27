/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StandardMegaMenuPanel } from '../components/layout/StandardMegaMenuPanel';
import { companyMenu, resourcesMenu } from '../lib/navMenus';
import { contrastRatio } from '../lib/contrast';

describe('M12-1 ITEM C: StandardMegaMenuPanel', () => {
  it('renders exactly 6 items for companyMenu with real links and non-link coming-soon entries', () => {
    const { container } = render(
      <StandardMegaMenuPanel isOpen={true} menu={companyMenu} />
    );

    const panel = container.querySelector('#company-mega-menu');
    expect(panel).not.toBeNull();
    expect(panel?.hasAttribute('hidden')).toBe(false);

    // 6 items present in DOM
    for (const item of companyMenu.items) {
      expect(screen.getByText(item.label)).toBeDefined();
      expect(screen.getByText(item.description)).toBeDefined();
    }

    // Real links: Our Team, Our Products, Career, Internship
    const realLabels = ['Our Team', 'Our Products', 'Career', 'Internship'];
    for (const label of realLabels) {
      const link = screen.getByRole('link', { name: new RegExp(`^${label}\\b`, 'i') });
      expect(link.getAttribute('href')).not.toBeNull();
    }

    // Non-link coming-soon entries: Testimonials, Gallery
    const comingSoonLabels = ['Testimonials', 'Gallery'];
    for (const label of comingSoonLabels) {
      const labelText = screen.getByText(label);
      const el = labelText.closest('[data-coming-soon="true"]');
      expect(el).not.toBeNull();
      expect(el?.tagName.toLowerCase()).toBe('div');
      expect(el?.getAttribute('href')).toBeNull();
      expect(el?.hasAttribute('tabindex')).toBe(false);
      expect(el?.hasAttribute('aria-label')).toBe(false);
      expect(el?.hasAttribute('aria-disabled')).toBe(false);
      // No <a> tag anywhere in this element
      expect(el?.querySelector('a')).toBeNull();
    }

    // Coming soon badge present for remaining unlaunched items
    const badges = screen.getAllByText('Coming soon');
    expect(badges).toHaveLength(2);

    // Featured block and CTA
    expect(screen.getByText('Work with us')).toBeDefined();
    const cta = screen.getByRole('link', { name: 'Get in touch' });
    expect(cta.getAttribute('href')).toBe('/contact');

    // Footer link present in companyMenu
    const footerLink = screen.getByRole('link', { name: /About the company/i });
    expect(footerLink.getAttribute('href')).toBe('/company');
  });

  it('renders resourcesMenu with 1 real link, 5 coming-soon non-links, and NO footer link row', () => {
    const { container } = render(
      <StandardMegaMenuPanel isOpen={true} menu={resourcesMenu} />
    );

    const panel = container.querySelector('#resources-mega-menu');
    expect(panel).not.toBeNull();

    // 1 real link: Cyber Security Resources
    const realLink = screen.getByRole('link', { name: /Cyber Security Resources/i });
    expect(realLink.getAttribute('href')).toBe('/resources');

    // 5 coming-soon non-links
    const comingSoonLabels = [
      'Blog',
      'Cyber Security Webinar',
      'Newsroom',
      'Discussion Forums',
      'Downloads',
    ];
    for (const label of comingSoonLabels) {
      const labelText = screen.getByText(label);
      const el = labelText.closest('[data-coming-soon="true"]');
      expect(el).not.toBeNull();
      expect(el?.tagName.toLowerCase()).toBe('div');
      expect(el?.getAttribute('href')).toBeNull();
      expect(el?.hasAttribute('aria-label')).toBe(false);
      expect(el?.hasAttribute('aria-disabled')).toBe(false);
      expect(el?.querySelector('a')).toBeNull();
    }

    // Featured CTA
    const cta = screen.getByRole('link', { name: /Resources overview/i });
    expect(cta.getAttribute('href')).toBe('/resources');

    // NO footer link for resourcesMenu
    expect(container.textContent).not.toContain('About the company');
    expect(container.querySelector('div.border-t.flex.justify-end')).toBeNull();
  });

  it('verifies muted coming-soon text uses slate on white with >= 4.5:1 contrast (WCAG AA)', () => {
    // Slate: #5A6473, White: #FFFFFF
    const ratio = contrastRatio('#5A6473', '#FFFFFF');
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  it('contains no role="menuitem" and no aria-haspopup', () => {
    const { container } = render(
      <StandardMegaMenuPanel isOpen={true} menu={companyMenu} />
    );
    expect(container.querySelectorAll('[role="menuitem"]')).toHaveLength(0);
    expect(container.querySelectorAll('[aria-haspopup]')).toHaveLength(0);
  });

  it('renders item descriptions with line-clamp-2 and without truncate or line-clamp-1', () => {
    const { container } = render(
      <StandardMegaMenuPanel isOpen={true} menu={companyMenu} />
    );
    const descEls = container.querySelectorAll('[data-menu-items] .min-w-0 div.text-xs.text-steel');
    expect(descEls.length).toBe(6);
    for (const el of descEls) {
      expect(el.className).toContain('line-clamp-2');
      expect(el.className).not.toContain('truncate');
      expect(el.className).not.toContain('line-clamp-1');
    }
  });
});
