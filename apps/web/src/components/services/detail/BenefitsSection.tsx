import React from 'react';
import { getServiceIcon } from '../../../lib/serviceIcons';

export interface BenefitItem {
  title: string;
  description: string;
}

export interface BenefitsSectionProps {
  serviceTitle: string;
  intro?: string | null;
  items: BenefitItem[];
  iconKey?: string | null;
}

export function BenefitsSection({
  serviceTitle,
  intro,
  items,
  iconKey,
}: BenefitsSectionProps) {
  if (!items || items.length === 0) {
    return null;
  }

  const Icon = getServiceIcon(iconKey);

  return (
    <section aria-labelledby="benefits-heading">
      <h2
        id="benefits-heading"
        className="font-heading text-2xl sm:text-3xl font-bold text-ink mb-4"
      >
        Benefits of {serviceTitle}
      </h2>
      {intro ? (
        <p className="text-slate text-base sm:text-lg mb-8 max-w-3xl leading-relaxed">
          {intro}
        </p>
      ) : null}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {items.map((item, idx) => (
          <div
            key={idx}
            className="border border-slate/15 bg-white rounded-card p-6 shadow-xs flex flex-col"
          >
            <div
              className="w-10 h-10 rounded-lg bg-silver-soft text-red flex items-center justify-center mb-4 flex-shrink-0"
              aria-hidden="true"
            >
              <Icon className="w-5 h-5" />
            </div>
            <h3 className="font-heading text-lg font-bold text-ink mb-2">
              {item.title}
            </h3>
            <p className="text-slate text-sm sm:text-base leading-relaxed">
              {item.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

