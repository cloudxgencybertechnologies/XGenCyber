import React from 'react';
import type { PublicServiceCard } from '@site/shared';
import { ServiceCard } from '../../home/ServiceCard';
import { hasRealContent } from '../../../lib/contentGuards';

export interface RelatedServicesProps {
  services: PublicServiceCard[];
  currentSlug: string;
}

export function RelatedServices({ services, currentSlug }: RelatedServicesProps) {
  if (!services || services.length === 0) {
    return null;
  }

  // Filter out self, placeholders, and cap at max 3
  const realServices = services
    .filter(
      (svc) =>
        svc.slug !== currentSlug &&
        hasRealContent(svc.title) &&
        hasRealContent(svc.summary),
    )
    .slice(0, 3);

  if (realServices.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="related-heading">
      <h2
        id="related-heading"
        className="font-heading text-2xl font-bold text-ink mb-6"
      >
        Related Services
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        {realServices.map((related) => (
          <ServiceCard key={related.slug} service={related} />
        ))}
      </div>
    </section>
  );
}
