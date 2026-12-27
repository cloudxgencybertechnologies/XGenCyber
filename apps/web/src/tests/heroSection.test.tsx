/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { HeroSection } from '../components/home/HeroSection';
import { FALLBACK_HOME_HERO } from '../lib/fallbacks';

afterEach(() => {
  cleanup();
});

describe('M11-2 ITEM B: Home SplitHero and AngularImageSlot', () => {
  it('renders SplitHero layout with two columns (content and media slots)', () => {
    const { container } = render(<HeroSection hero={FALLBACK_HOME_HERO} />);

    const contentSlot = container.querySelector('[data-slot="content"]');
    const mediaSlot = container.querySelector('[data-slot="media"]');

    expect(contentSlot, 'HeroSection must render SplitHero content slot').not.toBeNull();
    expect(mediaSlot, 'HeroSection must render SplitHero media slot').not.toBeNull();
  });

  it('renders exactly one h1 and required typography elements in content column', () => {
    const { container } = render(<HeroSection hero={FALLBACK_HOME_HERO} />);

    const h1Elements = container.querySelectorAll('h1');
    expect(h1Elements.length, 'Must have exactly one h1 in the hero section').toBe(1);

    const h1 = h1Elements[0]!;
    expect(h1.textContent).toContain(FALLBACK_HOME_HERO.headlineParts.regular);
    expect(h1.textContent).toContain(FALLBACK_HOME_HERO.headlineParts.italicAccent);

    // Eyebrow label
    expect(screen.getByText(FALLBACK_HOME_HERO.label)).toBeDefined();

    // Subtext (plain sentence, single paragraph)
    expect(screen.getByText(FALLBACK_HOME_HERO.subtext)).toBeDefined();

    // Consultation note
    expect(screen.getByText(FALLBACK_HOME_HERO.note as string)).toBeDefined();

    // CTAs with hrefs from settings
    const primaryLink = screen.getByRole('link', { name: FALLBACK_HOME_HERO.primaryCta.label });
    expect(primaryLink.getAttribute('href')).toBe(FALLBACK_HOME_HERO.primaryCta.href);

    const secondaryLink = screen.getByRole('link', { name: FALLBACK_HOME_HERO.secondaryCta.label });
    expect(secondaryLink.getAttribute('href')).toBe(FALLBACK_HOME_HERO.secondaryCta.href);
  });

  it('renders decorative AngularImageSlot variant="home" without priority and preserves IllustrativeMockup in media column', () => {
    const { container } = render(<HeroSection hero={FALLBACK_HOME_HERO} />);

    const mediaSlot = container.querySelector('[data-slot="media"]');
    expect(mediaSlot).not.toBeNull();

    // Angular image slot artwork
    const artImg = mediaSlot?.querySelector('img');
    expect(artImg).not.toBeNull();
    expect(artImg?.getAttribute('src')).toBe('/images/art-home.svg');
    expect(artImg?.getAttribute('alt')).toBe('');
    expect(artImg?.getAttribute('aria-hidden')).toBe('true');
    expect(artImg?.getAttribute('loading')).not.toBe('eager');
    expect(artImg?.getAttribute('fetchpriority')).toBeNull();

    // IllustrativeMockup in HeroSection uses compact mode: badge and 3 metrics are present, console block is omitted
    expect(mediaSlot?.textContent).toContain('Illustrative sample');
    expect(mediaSlot?.textContent).toContain('Scoped Systems');
    expect(mediaSlot?.textContent).toContain('Documented Findings');
    expect(mediaSlot?.textContent).toContain('Closed Items');
    expect(mediaSlot?.textContent).not.toContain('AUDIT TRAIL STREAM');
  });

  it('IllustrativeMockup supports compact prop: compact omits console feed while default full variant preserves it', async () => {
    const { IllustrativeMockup } = await import('../components/home/IllustrativeMockup');
    
    // Default (full) variant
    const { container: fullContainer } = render(<IllustrativeMockup />);
    expect(fullContainer.textContent).toContain('Illustrative sample');
    expect(fullContainer.textContent).toContain('Scoped Systems');
    expect(fullContainer.textContent).toContain('Documented Findings');
    expect(fullContainer.textContent).toContain('Closed Items');
    expect(fullContainer.textContent).toContain('AUDIT TRAIL STREAM');

    cleanup();

    // Compact variant
    const { container: compactContainer } = render(<IllustrativeMockup compact />);
    expect(compactContainer.textContent).toContain('Illustrative sample');
    expect(compactContainer.textContent).toContain('Scoped Systems');
    expect(compactContainer.textContent).toContain('Documented Findings');
    expect(compactContainer.textContent).toContain('Closed Items');
    expect(compactContainer.textContent).not.toContain('AUDIT TRAIL STREAM');
    expect(compactContainer.textContent).not.toContain('LIVE FEED');
  });

  it('contains no inline style attributes (style={{...}}) violating strict CSP', () => {
    const { container } = render(<HeroSection hero={FALLBACK_HOME_HERO} />);
    const elementsWithInlineStyle = container.querySelectorAll('[style]');
    expect(elementsWithInlineStyle.length).toBe(0);
  });
});
