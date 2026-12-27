import React from 'react';
import { Check } from 'lucide-react';
import type { PublicServiceCard } from '@site/shared';
import { SplitHero } from '../ui/SplitHero';
import { AngularImageSlot } from '../ui/AngularImageSlot';
import { Button } from '../ui/Button';
import { AppLink } from '../AppLink';
import { getServiceCategory } from '../../lib/serviceCategories';

export interface AiServicesHeroProps {
  services: PublicServiceCard[];
}

export function AiServicesHero({ services }: AiServicesHeroProps) {
  const aiCategory = getServiceCategory('ai');
  const aiServices = services
    .filter((s) => s.category === 'ai')
    .sort((a, b) => a.order - b.order)
    .slice(0, 4);

  const media = (
    <AngularImageSlot
      variant="ai"
      edge="right"
      width={800}
      height={500}
      alt=""
      priority={false}
      className="w-full max-w-lg lg:max-w-xl"
    />
  );

  const content = (
    <div className="max-w-xl">
      {/* Eyebrow */}
      <span className="inline-block text-xs font-mono uppercase tracking-[0.08em] text-red font-semibold mb-3">
        {aiCategory.title}
      </span>

      {/* Heading */}
      <h2
        id="ai-solutions-heading"
        className="text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight text-ink leading-tight mb-4"
      >
        AI{' '}
        <span className="font-serif italic font-normal text-red">
          Solutions
        </span>
      </h2>

      {/* Paragraph */}
      <p className="text-base md:text-lg text-slate leading-relaxed mb-6">
        {aiCategory.description}
      </p>

      {/* Checklist */}
      {aiServices.length > 0 && (
        <ul className="space-y-3 mb-8">
          {aiServices.map((service) => (
            <li key={service.slug}>
              <AppLink
                href={`/services/${service.slug}`}
                className="inline-flex items-center gap-3 text-ink hover:text-red transition-colors group font-medium text-sm sm:text-base"
              >
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-red/10 text-red flex items-center justify-center">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span className="group-hover:underline underline-offset-4">
                  {service.title}
                </span>
              </AppLink>
            </li>
          ))}
        </ul>
      )}

      {/* CTA */}
      <div>
        <Button href="/services#category-ai" variant="primary" size="lg">
          Explore AI Solutions
        </Button>
      </div>
    </div>
  );

  return (
    <SplitHero
      id="ai-solutions"
      aria-labelledby="ai-solutions-heading"
      className="bg-silver-soft/40 border-y border-border"
      reverse
      media={media}
      content={content}
    />
  );
}
