/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
});
import { HeroSection } from '../components/home/HeroSection';
import { Button } from '../components/ui/Button';
import { FALLBACK_HOME_HERO } from '../lib/fallbacks';

describe('M11-2 ITEM A: Link-styled buttons and no nested interactive elements in hero', () => {
  it('renders Button with href as an accessible link without nesting a button element', () => {
    render(
      <Button href="/test-destination" variant="primary" size="lg">
        Explore Services
      </Button>
    );

    const link = screen.getByRole('link', { name: /Explore Services/i });
    expect(link.getAttribute('href')).toBe('/test-destination');
    expect(link.querySelector('button')).toBeNull();
    expect(document.querySelector('button')).toBeNull();
  });

  it('ensures HeroSection contains no <button> nested inside <a> or <Link>', () => {
    const { container } = render(<HeroSection hero={FALLBACK_HOME_HERO} />);

    // HTML5 & WAI-ARIA validation: no interactive content nested inside interactive content
    const nestedButtons = container.querySelectorAll('a button, button a');
    expect(
      nestedButtons.length,
      `Found ${nestedButtons.length} nested interactive element(s) in HeroSection (e.g. <button> inside <a>)`
    ).toBe(0);

    // Primary and secondary CTAs in hero must be rendered directly as links
    const primaryCta = screen.getByRole('link', { name: FALLBACK_HOME_HERO.primaryCta.label });
    expect(primaryCta.getAttribute('href')).toBe(FALLBACK_HOME_HERO.primaryCta.href);
    expect(primaryCta.tagName.toLowerCase()).toBe('a');
    expect(primaryCta.querySelector('button')).toBeNull();

    const secondaryCta = screen.getByRole('link', { name: FALLBACK_HOME_HERO.secondaryCta.label });
    expect(secondaryCta.getAttribute('href')).toBe(FALLBACK_HOME_HERO.secondaryCta.href);
    expect(secondaryCta.tagName.toLowerCase()).toBe('a');
    expect(secondaryCta.querySelector('button')).toBeNull();
  });
});
