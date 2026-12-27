/** @vitest-environment jsdom */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import HomePage from './page';
import { FALLBACK_HOME_HERO } from '../lib/fallbacks';

afterEach(() => {
  cleanup();
});

describe('M11-3 ITEM D: Home Composition and Section Hierarchy', () => {
  it('renders home sections in exact M12-15 composition order: Hero -> Values -> AiServicesHero -> Services -> TrustStrip -> Spotlight -> FAQ -> CTA', async () => {
    const pageJsx = await HomePage();
    const { container } = render(pageJsx);

    // Collect all top-level sections inside the HomePage wrapper div
    const topDiv = container.firstElementChild as HTMLElement;
    expect(topDiv).not.toBeNull();

    const sections = Array.from(topDiv.children) as HTMLElement[];
    expect(sections.length).toBe(8);

    // 1. Hero
    expect(sections[0]!.querySelector('[data-slot="content"]'), 'Section 1 must be SplitHero').not.toBeNull();

    // 2. What Defines Us (Values)
    expect(sections[1]!.id, 'Section 2 must be What Defines Us with id="values"').toBe('values');

    // 3. AiServicesHero
    expect(sections[2]!.id, 'Section 3 must be AiServicesHero with id="ai-solutions"').toBe('ai-solutions');

    // 4. Services Showcase
    expect(sections[3]!.id, 'Section 4 must be ServicesShowcase with id="services"').toBe('services');
    expect(
      sections[3]!.getAttribute('aria-labelledby'),
      'Section 4 must be ServicesShowcase'
    ).toBe('services-showcase-heading');

    // 5. Trust Strip
    expect(
      sections[4]!.getAttribute('aria-label'),
      'Section 5 must be TrustStrip'
    ).toBe('Trust Commitments');

    // 6. Spotlight Cards
    expect(sections[5]!.textContent).toContain('ARTIFACT SAMPLES');

    // 7. FAQ Section
    expect(
      sections[6]!.getAttribute('aria-labelledby'),
      'Section 7 must be FaqSection'
    ).toBe('faq-heading');

    // 8. CTA Panel
    expect(sections[7]!.querySelector('h2')?.textContent).toContain(
      'Schedule a Confidential Scoping Call'
    );
  });

  it('does not render Engagement Models section or engagement id on home page', async () => {
    const pageJsx = await HomePage();
    const { container } = render(pageJsx);

    // Proves no element has aria-labelledby="engagement-heading"
    expect(container.querySelector('[aria-labelledby="engagement-heading"]')).toBeNull();

    // Proves no element has id="engagement"
    expect(container.querySelector('#engagement')).toBeNull();

    // Proves "Engagement Models" text is not rendered anywhere on home page
    expect(container.textContent).not.toContain('Engagement Models');
  });

  it('renders exactly one h1 element across the entire home page', async () => {
    const pageJsx = await HomePage();
    const { container } = render(pageJsx);

    const h1s = container.querySelectorAll('h1');
    expect(h1s.length, 'Home page must have exactly one h1 heading').toBe(1);
    expect(h1s[0]!.textContent).toContain(FALLBACK_HOME_HERO.headlineParts.regular);
  });

  it('does not render methodology <ol> on home page and renders values section with id="values"', async () => {
    const pageJsx = await HomePage();
    const { container } = render(pageJsx);

    const methodology = container.querySelector('#methodology');
    expect(methodology, 'Home page must not render old #methodology section').toBeNull();

    const values = container.querySelector('#values');
    expect(values, 'Home page must render #values section').not.toBeNull();

    const ol = values?.querySelector('ol');
    expect(ol, 'Values section must not contain an ordered list').toBeNull();

    const valueCards = values?.querySelectorAll('h3');
    expect(valueCards?.length, 'Values section must contain exactly 3 cards').toBe(3);
  });

  it('renders hero primary and secondary CTA links with exact hrefs from settings', async () => {
    const pageJsx = await HomePage();
    render(pageJsx);

    const primaryLink = screen.getByRole('link', { name: FALLBACK_HOME_HERO.primaryCta.label });
    expect(primaryLink.getAttribute('href')).toBe(FALLBACK_HOME_HERO.primaryCta.href);

    const secondaryLink = screen.getByRole('link', { name: FALLBACK_HOME_HERO.secondaryCta.label });
    expect(secondaryLink.getAttribute('href')).toBe(FALLBACK_HOME_HERO.secondaryCta.href);
  });

  it('renders zero elements with inline style attributes across the entire home page', async () => {
    const pageJsx = await HomePage();
    const { container } = render(pageJsx);

    const styledElements = container.querySelectorAll('[style]');
    expect(styledElements.length, 'No inline style attributes allowed under strict CSP').toBe(0);
  });

  it('scans all new and changed home components for forbidden "style=" attributes in source code', () => {
    const targetFiles = [
      'components/home/HeroSection.tsx',
      'components/home/ProcessSteps.tsx',
      'components/home/ValuesSection.tsx',
      'components/ui/SplitHero.tsx',
      'components/ui/AngularImageSlot.tsx',
      'components/ui/ValueCard.tsx',
      'app/page.tsx',
    ];

    const violations: string[] = [];
    const srcDir = path.resolve(__dirname, '..');

    for (const relPath of targetFiles) {
      const fullPath = path.join(srcDir, relPath);
      const content = fs.readFileSync(fullPath, 'utf8');
      if (content.includes('style=')) {
        violations.push(relPath);
      }
    }

    expect(
      violations,
      `Forbidden style= attribute found in source files: ${violations.join(', ')}`
    ).toEqual([]);
  });
});
