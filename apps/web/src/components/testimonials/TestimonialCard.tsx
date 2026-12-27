import React from 'react';
import Link from '../AppLink';
import type { PublicTestimonial } from '@site/shared';

export interface TestimonialCardProps {
  testimonial: PublicTestimonial;
  serviceName?: string;
  className?: string;
}

function getInitials(name?: string | null, org?: string | null): string {
  const source = name?.trim() || org?.trim() || '';
  if (!source) return '';
  const parts = source.split(/\s+/).filter(Boolean);
  const first = parts[0];
  if (!first) return '';
  if (parts.length === 1) return first.slice(0, 2).toUpperCase();
  const last = parts[parts.length - 1] ?? '';
  return ((first[0] ?? '') + (last[0] ?? '')).toUpperCase();
}

export function TestimonialCard({
  testimonial,
  serviceName,
  className = '',
}: TestimonialCardProps) {
  const isAnonymous = !testimonial.displayName;
  const initials = isAnonymous ? '' : getInitials(testimonial.displayName, testimonial.organization);

  return (
    <article
      className={`flex flex-col justify-between rounded-xl border border-border bg-white p-6 sm:p-8 shadow-xs transition hover:border-red hover:shadow-md ${className}`}
    >
      <div>
        <div className="flex items-center justify-between gap-4 mb-4">
          {/* Avatar Monogram or Abstract Icon */}
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red/10 text-red font-semibold text-sm select-none">
            {initials ? (
              <span>{initials}</span>
            ) : (
              <svg
                className="h-5 w-5 text-red/70"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            )}
          </div>

          {testimonial.relatedServiceSlug && (
            <div className="text-xs">
              <Link
                href={`/services/${testimonial.relatedServiceSlug}`}
                className="inline-flex items-center rounded-full bg-silver-soft px-2.5 py-0.5 font-medium text-carbon border border-border hover:border-red hover:text-red transition-colors"
              >
                {serviceName || testimonial.relatedServiceSlug}
              </Link>
            </div>
          )}
        </div>

        {/* Quote Block */}
        <blockquote className="text-base sm:text-lg leading-relaxed text-ink italic">
          &ldquo;{testimonial.quote}&rdquo;
        </blockquote>
      </div>

      {/* Author / Org Citation */}
      <footer className="mt-6 pt-4 border-t border-border/60">
        <cite className="not-italic block">
          {!isAnonymous && (
            <span className="block font-semibold text-ink text-sm sm:text-base">
              {testimonial.displayName}
            </span>
          )}
          <span className="block text-xs sm:text-sm text-slate mt-0.5">
            {testimonial.authorRole}
            {testimonial.organization ? ` · ${testimonial.organization}` : ''}
          </span>
        </cite>
      </footer>
    </article>
  );
}