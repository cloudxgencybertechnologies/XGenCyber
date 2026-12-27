'use client';

import React from 'react';
import Link from '../AppLink';
import type { PublicTestimonial } from '@site/shared';
import { TestimonialCard } from './TestimonialCard';

export interface TestimonialsBrowserProps {
  testimonials: PublicTestimonial[];
  activeService?: string;
  servicesMap?: Record<string, string>;
}

export function TestimonialsBrowser({
  testimonials,
  activeService,
  servicesMap = {},
}: TestimonialsBrowserProps): React.JSX.Element {
  // Extract all unique service slugs referenced in testimonials
  const representedServiceSlugs = Array.from(
    new Set(
      testimonials
        .map((t) => t.relatedServiceSlug)
        .filter((slug): slug is string => Boolean(slug)),
    ),
  );

  const filtered = activeService
    ? testimonials.filter((t) => t.relatedServiceSlug === activeService)
    : testimonials;

  function buildUrl(service?: string): string {
    return service ? `/testimonials?service=${encodeURIComponent(service)}` : '/testimonials';
  }

  return (
    <div>
      {/* Service Filter Chips (rendered when at least one service is tagged) */}
      {representedServiceSlugs.length > 0 && (
        <div
          className="mb-8 flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Filter testimonials by service"
        >
          <Link
            href={buildUrl(undefined)}
            role="tab"
            aria-selected={!activeService}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              !activeService
                ? 'bg-red text-white shadow-sm'
                : 'border border-border bg-white text-ink/75 hover:bg-surface hover:text-ink'
            }`}
          >
            All Services
          </Link>

          {representedServiceSlugs.map((slug) => {
            const isSelected = activeService === slug;
            const label = servicesMap[slug] || slug.replace(/-/g, ' ');

            return (
              <Link
                key={slug}
                href={buildUrl(isSelected ? undefined : slug)}
                role="tab"
                aria-selected={isSelected}
                className={`rounded-full px-4 py-1.5 text-sm font-medium capitalize transition ${
                  isSelected
                    ? 'bg-red text-white shadow-sm'
                    : 'border border-border bg-white text-ink/75 hover:bg-surface hover:text-ink'
                }`}
              >
                {label}
              </Link>
            );
          })}
        </div>
      )}

      {/* Honest Permission Note */}
      <div className="mb-8 flex items-start gap-3 rounded-lg border border-border/80 bg-red/5 p-4 text-xs sm:text-sm text-slate">
        <svg
          className="h-5 w-5 shrink-0 text-red mt-0.5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
          />
        </svg>
        <p className="leading-relaxed">
          Every testimonial is published with explicit written authorization from the client. Unattributed quotes reflect real engagements where the client requested confidentiality.
        </p>
      </div>

      {/* Testimonials Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-white p-12 text-center">
          <p className="text-base text-slate">No testimonials found for this service.</p>
          <div className="mt-4">
            <Link
              href="/testimonials"
              className="text-sm font-medium text-red hover:underline focus:outline-none focus:ring-2 focus:ring-red rounded"
            >
              Clear filter
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {filtered.map((item, idx) => (
            <TestimonialCard
              key={`${item.displayName || 'anon'}-${idx}`}
              testimonial={item}
              serviceName={item.relatedServiceSlug ? servicesMap[item.relatedServiceSlug] : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

