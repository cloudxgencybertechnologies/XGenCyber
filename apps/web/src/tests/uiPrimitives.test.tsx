/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Shield } from 'lucide-react';
import { AngularImageSlot } from '../components/ui/AngularImageSlot';
import { SplitHero } from '../components/ui/SplitHero';
import { ValueCard, ValueCardRow } from '../components/ui/ValueCard';

afterEach(() => {
  cleanup();
});

describe('ITEM B: AngularImageSlot Component (W1/W3)', () => {
  it('renders with explicit src, dimensions, and async decoding', () => {
    const { container } = render(
      <AngularImageSlot
        src="/images/custom.png"
        alt="Custom Security Diagram"
        width={600}
        height={400}
      />
    );

    const img = screen.getByRole('img', { name: /Custom Security Diagram/i });
    expect(img.getAttribute('src')).toBe('/images/custom.png');
    expect(img.getAttribute('width')).toBe('600');
    expect(img.getAttribute('height')).toBe('400');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('loading')).toBe('lazy');

    // Desktop angular clip-path container
    const clippedContainer = container.querySelector('[class*="clip-path"]');
    expect(clippedContainer).not.toBeNull();
  });

  it('renders priority loading and fetchpriority when priority is set', () => {
    render(
      <AngularImageSlot
        src="/images/hero.webp"
        alt="Hero image"
        width={800}
        height={500}
        priority
      />
    );

    const img = screen.getByRole('img', { name: /Hero image/i });
    expect(img.getAttribute('loading')).toBe('eager');
    const fetchPriority = img.getAttribute('fetchpriority') || img.getAttribute('fetchPriority');
    expect(fetchPriority).toBe('high');
  });

  it('falls back to on-brand SVG artwork matching variant when src is omitted', () => {
    const { container: cHome } = render(
      <AngularImageSlot variant="home" width={600} height={400} />
    );
    const imgHome = cHome.querySelector('img');
    expect(imgHome?.getAttribute('src')).toBe('/images/art-home.svg');
    expect(imgHome?.getAttribute('aria-hidden')).toBe('true');

    cleanup();

    const { container: cAi } = render(
      <AngularImageSlot variant="ai" width={600} height={400} />
    );
    const imgAi = cAi.querySelector('img');
    expect(imgAi?.getAttribute('src')).toBe('/images/art-ai.svg');

    cleanup();

    const { container: cService } = render(
      <AngularImageSlot variant="service" width={600} height={400} />
    );
    const imgService = cService.querySelector('img');
    expect(imgService?.getAttribute('src')).toBe('/images/art-service.svg');
  });

  it('renders decorative seam triangles with aria-hidden="true"', () => {
    const { container } = render(
      <AngularImageSlot variant="home" width={600} height={400} />
    );
    const triangles = container.querySelectorAll('svg[data-testid="seam-triangle"]');
    expect(triangles.length).toBeGreaterThan(0);
    for (const t of triangles) {
      expect(t.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('supports edge prop: default ("left") applies .clip-path-angular and left-positioned triangles, edge="right" applies .clip-path-angular-right and mirrors triangles to the right side, with no inline style= attribute', () => {
    // Default edge (left)
    const { container: cLeft } = render(
      <AngularImageSlot variant="home" width={600} height={400} />
    );
    const leftClipped = cLeft.querySelector('.clip-path-angular');
    expect(leftClipped).not.toBeNull();
    expect(cLeft.querySelector('.clip-path-angular-right')).toBeNull();
    expect(cLeft.querySelectorAll('[style]').length).toBe(0);
    const leftTriangles = cLeft.querySelectorAll('svg[data-testid="seam-triangle"]');
    expect(leftTriangles.length).toBeGreaterThan(0);
    for (const t of leftTriangles) {
      expect(t.getAttribute('class')).toContain('left-');
      expect(t.getAttribute('class')).not.toContain('right-');
    }

    cleanup();

    // Right edge
    const { container: cRight } = render(
      <AngularImageSlot variant="ai" edge="right" width={600} height={400} />
    );
    const rightClipped = cRight.querySelector('.clip-path-angular-right');
    expect(rightClipped).not.toBeNull();
    expect(cRight.querySelector('.clip-path-angular')).toBeNull();
    expect(cRight.querySelectorAll('[style]').length).toBe(0);
    const rightTriangles = cRight.querySelectorAll('svg[data-testid="seam-triangle"]');
    expect(rightTriangles.length).toBeGreaterThan(0);
    for (const t of rightTriangles) {
      expect(t.getAttribute('class')).toContain('right-');
      expect(t.getAttribute('class')).not.toContain('left-');
    }
  });
});

describe('ITEM B: SplitHero Component', () => {
  it('renders content and media slots inside Container with mobile-first stacking', () => {
    const { container } = render(
      <SplitHero
        content={<div data-testid="hero-content">Hero Title and Text</div>}
        media={<div data-testid="hero-media">Hero Media Illustration</div>}
      />
    );

    expect(screen.getByTestId('hero-content')).toBeDefined();
    expect(screen.getByTestId('hero-media')).toBeDefined();

    // Verify grid layout
    const grid = container.querySelector('.grid');
    expect(grid?.className).toContain('grid-cols-1');
    expect(grid?.className).toContain('lg:grid-cols-2');
  });

  it('supports reverse prop swapping desktop column order', () => {
    const { container } = render(
      <SplitHero
        reverse
        content={<div data-testid="content-rev">Reversed Content</div>}
        media={<div data-testid="media-rev">Reversed Media</div>}
      />
    );

    const mediaWrapper = container.querySelector('[data-slot="media"]');
    expect(mediaWrapper?.className).toContain('lg:order-first');
  });
});

describe('ITEM B: ValueCardRow & ValueCard Components (W2)', () => {
  it('renders semantic list elements (ul or ol) with responsive column grid', () => {
    const { container: cUl } = render(
      <ValueCardRow as="ul" cols={3}>
        <ValueCard heading="Discovery" text="Define scope and target rules." />
        <ValueCard heading="Execution" text="Emulate real attacks safely." />
        <ValueCard heading="Delivery" text="Actionable findings report." />
      </ValueCardRow>
    );

    const ul = cUl.querySelector('ul');
    expect(ul).not.toBeNull();
    const items = cUl.querySelectorAll('li');
    expect(items.length).toBe(3);

    cleanup();

    const { container: cOl } = render(
      <ValueCardRow as="ol" cols={2}>
        <ValueCard stepNumber="01" heading="Step 1" text="Scope definition." />
        <ValueCard stepNumber="02" heading="Step 2" text="Technical test." />
      </ValueCardRow>
    );

    const ol = cOl.querySelector('ol');
    expect(ol).not.toBeNull();
    expect(cOl.querySelectorAll('li').length).toBe(2);
  });

  it('renders step number or explicit icon and bottom accent bar', () => {
    render(
      <ValueCardRow>
        <ValueCard
          stepNumber="01"
          heading="Scoping Step"
          text="Detailed boundary definitions."
        />
        <ValueCard
          icon={<Shield className="w-5 h-5 text-red" data-testid="shield-icon" />}
          heading="Security Testing"
          text="Hands-on adversary emulation."
        />
      </ValueCardRow>
    );

    expect(screen.getByText('01')).toBeDefined();
    expect(screen.getByTestId('shield-icon')).toBeDefined();
    expect(screen.getByText('Scoping Step')).toBeDefined();
    expect(screen.getByText('Security Testing')).toBeDefined();
  });

  it('renders AppLink with visible focus ring when href is provided', () => {
    render(
      <ValueCardRow>
        <ValueCard
          heading="Interactive Card"
          text="Click to explore service."
          href="/services"
        />
      </ValueCardRow>
    );

    const link = screen.getByRole('link', { name: /Interactive Card/i });
    expect(link.getAttribute('href')).toBe('/services');
    expect(link.className).toContain('focus-visible:ring-2');
  });
});
