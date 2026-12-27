/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { ValuesSection } from '../components/home/ValuesSection';

afterEach(() => {
  cleanup();
});

describe('M12-13: Values Section (What defines us - redesigned)', () => {
  it('renders section with id="values", aria-label="What defines us", eyebrow "OUR PILLARS", and h2 with italic accent', () => {
    const { container } = render(<ValuesSection />);

    const section = container.querySelector('section#values');
    expect(section, 'Section must have id="values"').not.toBeNull();
    expect(section?.getAttribute('aria-label')).toBe('What defines us');

    // Eyebrow assertions: mono text "OUR PILLARS" with blue horizontal rule
    expect(screen.getByText('OUR PILLARS')).toBeDefined();
    const eyebrowContainer = container.querySelector('[data-slot="eyebrow"]');
    expect(eyebrowContainer).not.toBeNull();
    expect(eyebrowContainer?.querySelector('.bg-red')).not.toBeNull();

    // h2 heading assertions: "What Defines" and italic "Us"
    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading.textContent).toContain('What Defines');
    expect(heading.textContent).toContain('Us');
    const italicSpan = heading.querySelector('span');
    expect(italicSpan?.textContent).toBe('Us');
    expect(italicSpan?.className).toContain('font-serif');
    expect(italicSpan?.className).toContain('italic');
    expect(italicSpan?.className).toContain('text-red');
  });

  it('renders exact lead paragraph copy', () => {
    render(<ValuesSection />);
    expect(
      screen.getByText(
        "We're more than a tech company — we're a strategic partner in building secure, intelligent, and scalable digital solutions."
      )
    ).toBeDefined();
  });

  it('renders exactly 3 cards with h3 headings, exact descriptions, and bottom blue accent rules', () => {
    const { container } = render(<ValuesSection />);

    const h3s = screen.getAllByRole('heading', { level: 3 });
    expect(h3s.length).toBe(3);
    expect(h3s[0]?.textContent).toBe('Protect');
    expect(h3s[1]?.textContent).toBe('Detect');
    expect(h3s[2]?.textContent).toBe('Respond');

    expect(
      screen.getByText('Stay ahead of threats with proactive security solutions.')
    ).toBeDefined();
    expect(
      screen.getByText('Identify risks early with intelligent monitoring.')
    ).toBeDefined();
    expect(
      screen.getByText('Act fast with expert support and response.')
    ).toBeDefined();

    // Verify grid layout: 1 col on mobile, 3 cols from md and up
    const cardsGrid = container.querySelector('[data-slot="cards-grid"]');
    expect(cardsGrid?.className).toContain('grid-cols-1');
    expect(cardsGrid?.className).toContain('md:grid-cols-3');

    // Verify bottom blue rule in each card (about 40px wide, 2px)
    const cardBottomBars = container.querySelectorAll('[data-slot="card-bottom-rule"]');
    expect(cardBottomBars.length).toBe(3);
    cardBottomBars.forEach((bar) => {
      expect(bar.className).toContain('bg-red');
      expect(bar.className).toContain('w-10');
      expect(bar.className).toContain('h-0.5');
    });
  });

  it('does NOT render an ordered list (<ol>) of steps', () => {
    const { container } = render(<ValuesSection />);
    expect(container.querySelector('ol')).toBeNull();
  });

  it('renders aria-hidden decorative icons inside bg-silver-soft tiles', () => {
    const { container } = render(<ValuesSection />);
    const iconTiles = container.querySelectorAll('.bg-silver-soft');
    expect(iconTiles.length).toBeGreaterThanOrEqual(3);

    const svgIcons = container.querySelectorAll('[data-slot="cards-grid"] svg');
    expect(svgIcons.length).toBe(3);
    svgIcons.forEach((svg) => {
      expect(svg.getAttribute('aria-hidden')).toBe('true');
    });
  });

  it('renders decorative shield picture hidden below lg with explicit width 690 and height 640', () => {
    const { container } = render(<ValuesSection />);
    const mediaContainer = container.querySelector('[data-slot="values-media"]');
    expect(mediaContainer, 'Media container must exist').not.toBeNull();
    expect(mediaContainer?.className).toContain('hidden');
    expect(mediaContainer?.className).toContain('lg:block');

    const img = mediaContainer?.querySelector('img');
    expect(img, 'Plain img element must be rendered').not.toBeNull();
    expect(img?.getAttribute('src')).toBe('/images/values-shield.webp');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('width')).toBe('690');
    expect(img?.getAttribute('height')).toBe('640');
    expect(img?.getAttribute('loading')).toBe('lazy');

    // Two silver-soft translucent shapes behind it
    const backdropShapes = mediaContainer?.querySelectorAll('[data-slot="shape-backdrop"]');
    expect(backdropShapes?.length).toBe(2);
    backdropShapes?.forEach((shape) => {
      expect(shape.className).toContain('bg-silver-soft');
      expect(shape.className).toContain('-skew-x-12');
    });
  });

  it('contains no inline style attributes (style={{...}}) violating strict CSP', () => {
    const { container } = render(<ValuesSection />);
    const elementsWithInlineStyle = container.querySelectorAll('[style]');
    expect(elementsWithInlineStyle.length).toBe(0);
  });
});
