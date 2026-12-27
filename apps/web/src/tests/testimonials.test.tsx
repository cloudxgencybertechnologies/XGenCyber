/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import type { PublicTestimonial } from '@site/shared';
import { TestimonialCard } from '../components/testimonials/TestimonialCard';
import { TestimonialsBrowser } from '../components/testimonials/TestimonialsBrowser';
import { FeaturedTestimonialsSection } from '../components/home/FeaturedTestimonialsSection';
import TestimonialsPage, { generateMetadata } from '../app/testimonials/page';
import * as testimonialsApi from '../lib/testimonialsApi';
import * as api from '../lib/api';

vi.mock('../lib/testimonialsApi');
vi.mock('../lib/api');

describe('Web Testimonials (M12-6)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getPublicServicesWithFallback).mockResolvedValue([
      {
        slug: 'cloud-penetration-testing',
        title: 'Cloud Penetration Testing',
        summary: 'Cloud security audit.',
        category: 'security',
        order: 1,
      },
    ] as unknown as api.FallbackAwareServices);
  });

  afterEach(() => {
    cleanup();
  });

  const sampleNamedTestimonial: PublicTestimonial = {
    quote: 'Antigravity gave us absolute confidence before our enterprise compliance audit.',
    displayName: 'Jordan Lee',
    authorRole: 'Head of Compliance',
    organization: 'HealthSecure Inc',
    relatedServiceSlug: 'cloud-penetration-testing',
    featured: true,
  };

  const sampleAnonTestimonial: PublicTestimonial = {
    quote: 'The red team exercise identified critical blindspots before attackers could exploit them.',
    displayName: null,
    authorRole: 'Chief Information Security Officer',
    organization: 'Fintech Enterprise',
    relatedServiceSlug: 'cloud-penetration-testing',
    featured: false,
  };

  it('renders a named testimonial card with blockquote, cite, monogram, and role/org', () => {
    const { container } = render(
      <TestimonialCard
        testimonial={sampleNamedTestimonial}
        serviceName="Cloud Penetration Testing"
      />,
    );

    const blockquote = container.querySelector('blockquote');
    expect(blockquote).not.toBeNull();
    expect(blockquote?.textContent).toContain('Antigravity gave us absolute confidence');

    const cite = container.querySelector('cite');
    expect(cite).not.toBeNull();
    expect(screen.getByText('Jordan Lee')).toBeDefined();
    expect(screen.getByText(/Head of Compliance/)).toBeDefined();
    expect(screen.getByText(/HealthSecure Inc/)).toBeDefined();

    // Monogram contains initials JL
    expect(screen.getByText('JL')).toBeDefined();
    // Related service badge
    expect(screen.getByText('Cloud Penetration Testing')).toBeDefined();
  });

  it('renders an anonymous testimonial without any dummy placeholder name', () => {
    const { container } = render(
      <TestimonialCard testimonial={sampleAnonTestimonial} />,
    );

    expect(screen.getByText(/Chief Information Security Officer/)).toBeDefined();
    expect(screen.getByText(/Fintech Enterprise/)).toBeDefined();

    // Must NOT contain placeholder names like "Anonymous", "Client", or bracketed text
    expect(container.textContent).not.toContain('Anonymous');
    expect(container.textContent).not.toContain('anonymous');
    expect(container.textContent).not.toMatch(/\[.*?\]/);
  });

  it('TestimonialsBrowser renders service filter chips and filters testimonials', () => {
    const list: PublicTestimonial[] = [
      sampleNamedTestimonial,
      {
        ...sampleAnonTestimonial,
        relatedServiceSlug: 'ai-security-review',
      },
    ];

    render(
      <TestimonialsBrowser
        testimonials={list}
        servicesMap={{
          'cloud-penetration-testing': 'Cloud Penetration Testing',
          'ai-security-review': 'AI Security Review',
        }}
      />,
    );

    expect(screen.getByRole('tab', { name: 'All Services' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Cloud Penetration Testing' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'AI Security Review' })).toBeDefined();
    expect(screen.getByText('Jordan Lee')).toBeDefined();
  });

  it('TestimonialsPage renders honest empty state when 0 testimonials exist', async () => {
    vi.mocked(testimonialsApi.getPublicTestimonials).mockResolvedValue({
      ok: true,
      data: { data: [], total: 0 },
    });

    const pageElement = await TestimonialsPage({ searchParams: Promise.resolve({}) });
    render(pageElement);

    expect(screen.getByText('No testimonials published yet')).toBeDefined();
    expect(screen.getByText(/Testimonials will appear here once confirmed and authorized/)).toBeDefined();
  });

  it('generateMetadata sets robots noindex when empty and indexable when populated', async () => {
    // Empty state
    vi.mocked(testimonialsApi.getPublicTestimonials).mockResolvedValueOnce({
      ok: true,
      data: { data: [], total: 0 },
    });
    const metaEmpty = await generateMetadata();
    expect(metaEmpty.robots).toEqual({ index: false, follow: false });

    // Populated state
    vi.mocked(testimonialsApi.getPublicTestimonials).mockResolvedValueOnce({
      ok: true,
      data: { data: [sampleNamedTestimonial], total: 1 },
    });
    const metaPopulated = await generateMetadata();
    expect(metaPopulated.robots).toEqual({ index: true, follow: true });
  });

  it('FeaturedTestimonialsSection returns null when 0 featured testimonials exist', () => {
    const element = FeaturedTestimonialsSection({ testimonials: [sampleAnonTestimonial] }); // featured is false
    expect(element).toBeNull();
  });

  it('FeaturedTestimonialsSection renders section and link when featured testimonials exist', () => {
    const element = FeaturedTestimonialsSection({
      testimonials: [sampleNamedTestimonial],
      servicesMap: { 'cloud-penetration-testing': 'Cloud Penetration Testing' },
    });
    expect(element).not.toBeNull();
    render(element!);

    expect(screen.getByText('What Our Clients Say')).toBeDefined();
    expect(screen.getByText('Jordan Lee')).toBeDefined();
    expect(screen.getByText('View all client testimonials')).toBeDefined();
  });

  it('renders stored XSS inertly in quote, displayName, authorRole, and organization on cards', () => {
    const xssPayload: PublicTestimonial = {
      quote: '<script>alert("xss")</script><img src=x onerror=alert(1)> Quote text',
      displayName: '<script>alert("name")</script> Alice',
      authorRole: '<b onmouseover=alert(1)>CISO</b>',
      organization: '<iframe src="javascript:alert(1)">Acme</iframe>',
      featured: true,
    };

    const { container } = render(<TestimonialCard testimonial={xssPayload} />);

    // In React, text is escaped; verify no script or iframe DOM elements exist
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.textContent).toContain('<script>alert("xss")</script>');
    expect(container.textContent).toContain('<b onmouseover=alert(1)>CISO</b>');
  });

  it('never renders permissionNote or unredacted anonymous name in HTML on /testimonials or home strip', async () => {
    vi.mocked(testimonialsApi.getPublicTestimonials).mockResolvedValue({
      ok: true,
      data: { data: [sampleAnonTestimonial, sampleNamedTestimonial], total: 2 },
    });

    const pageElement = await TestimonialsPage({ searchParams: Promise.resolve({}) });
    const { container: pageContainer } = render(pageElement);
    expect(pageContainer.innerHTML).not.toContain('permissionNote');
    expect(pageContainer.innerHTML).not.toContain('Written release');

    const stripElement = FeaturedTestimonialsSection({ testimonials: [sampleAnonTestimonial, sampleNamedTestimonial] });
    const { container: stripContainer } = render(stripElement!);
    expect(stripContainer.innerHTML).not.toContain('permissionNote');
    expect(stripContainer.innerHTML).not.toContain('Written release');
  });
});
