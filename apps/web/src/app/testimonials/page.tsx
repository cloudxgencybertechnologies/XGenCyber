import React from 'react';
import type { Metadata } from 'next';
import { Container } from '../../components/ui/Container';
import { PageHeader } from '../../components/ui/PageHeader';
import { Breadcrumbs } from '../../components/ui/Breadcrumbs';
import { TestimonialsBrowser } from '../../components/testimonials/TestimonialsBrowser';
import { getPublicTestimonials } from '../../lib/testimonialsApi';
import { getPublicServicesWithFallback } from '../../lib/api';
import { siteConfig } from '../../config/site';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const res = await getPublicTestimonials();
  const hasItems = res.ok && res.data.total > 0;

  return {
    title: 'Client Testimonials',
    description: 'Client experiences and feedback published only with explicit written authorization.',
    alternates: {
      canonical: `${siteConfig.siteUrl}/testimonials`,
    },
    robots: hasItems
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      title: 'Client Testimonials',
      description: 'Client experiences and feedback published only with explicit written authorization.',
      url: `${siteConfig.siteUrl}/testimonials`,
      type: 'website',
    },
  };
}

interface PageProps {
  searchParams: Promise<{ service?: string }>;
}

export default async function TestimonialsPage({ searchParams }: PageProps) {
  const resolvedParams = await searchParams;
  const activeService = resolvedParams.service?.trim();

  const [testimonialsRes, services] = await Promise.all([
    getPublicTestimonials(activeService ? { service: activeService } : undefined),
    getPublicServicesWithFallback(),
  ]);

  const testimonials = testimonialsRes.ok ? testimonialsRes.data.data : [];
  const total = testimonialsRes.ok ? testimonialsRes.data.total : 0;

  // Build service slug-to-title lookup map
  const servicesMap: Record<string, string> = {};
  for (const s of services) {
    servicesMap[s.slug] = s.title;
  }

  const breadcrumbs = [
    { label: 'Home', href: '/' },
    { label: 'Testimonials', href: '/testimonials' },
  ];

  return (
    <main className="bg-surface min-h-screen py-10 sm:py-16">
      <Container>
        <Breadcrumbs items={breadcrumbs} className="mb-6" />

        <PageHeader
          title="Client Testimonials"
          description="Client experiences and feedback published only with explicit written authorization."
          className="mb-10 sm:mb-14"
        />

        {total === 0 && !activeService ? (
          <div className="rounded-2xl border border-border bg-white p-12 text-center sm:p-16">
            <h2 className="font-serif text-2xl font-bold text-ink">
              No testimonials published yet
            </h2>
            <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-slate">
              Testimonials will appear here once confirmed and authorized by our clients.
            </p>
          </div>
        ) : (
          <TestimonialsBrowser
            testimonials={testimonials}
            activeService={activeService}
            servicesMap={servicesMap}
          />
        )}
      </Container>
    </main>
  );
}

