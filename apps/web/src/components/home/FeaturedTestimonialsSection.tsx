import React from 'react';
import Link from '../AppLink';
import { Container } from '../ui/Container';
import { TestimonialCard } from '../testimonials/TestimonialCard';
import type { PublicTestimonial } from '@site/shared';

export interface FeaturedTestimonialsSectionProps {
  testimonials?: PublicTestimonial[];
  servicesMap?: Record<string, string>;
}

export function FeaturedTestimonialsSection({
  testimonials,
  servicesMap = {},
}: FeaturedTestimonialsSectionProps) {
  if (!testimonials || testimonials.length === 0) {
    return null;
  }

  const featuredItems = testimonials.filter((t) => t.featured).slice(0, 3);
  if (featuredItems.length === 0) {
    return null;
  }

  return (
    <section className="border-t border-border bg-white py-16 sm:py-24">
      <Container>
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-10 sm:mb-12">
          <div>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-ink">
              What Our Clients Say
            </h2>
            <p className="mt-3 text-base sm:text-lg text-slate max-w-xl">
              Real feedback from clients who have granted written permission to share their experience.
            </p>
          </div>
          <Link
            href="/testimonials"
            className="inline-flex items-center text-sm font-semibold text-red hover:text-red-hover group"
          >
            <span>View all client testimonials</span>
            <span className="ml-1 transition-transform group-hover:translate-x-1" aria-hidden="true">
              &rarr;
            </span>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {featuredItems.map((item, idx) => (
            <TestimonialCard
              key={`${item.displayName || 'anon'}-${idx}`}
              testimonial={item}
              serviceName={item.relatedServiceSlug ? servicesMap[item.relatedServiceSlug] : undefined}
            />
          ))}
        </div>
      </Container>
    </section>
  );
}
