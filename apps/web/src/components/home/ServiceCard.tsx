import React from 'react';
import Link from '../AppLink';
import { ArrowRight } from 'lucide-react';
import type { PublicServiceCard } from '@site/shared';
import { getServiceIcon } from '../../lib/serviceIcons';

export interface ServiceCardProps {
  service: PublicServiceCard;
}

export function ServiceCard({ service }: ServiceCardProps) {
  const IconComponent = getServiceIcon(service.iconKey);

  return (
    <div className="flex flex-col justify-between p-6 rounded-xl bg-white border border-border hover:border-slate/40 transition-all hover:shadow-md group">
      <div>
        {/* Top meta */}
        <div className="flex items-center justify-between mb-4">
          <div className="w-10 h-10 rounded-lg bg-silver-soft flex items-center justify-center text-red group-hover:bg-red group-hover:text-white transition-colors">
            <IconComponent className="w-5 h-5" aria-hidden="true" />
          </div>
          <span className="text-xs font-mono font-medium text-slate uppercase tracking-wider bg-surface px-2 py-0.5 rounded border border-border/60">
            {service.group.name}
          </span>
        </div>

        {/* Content */}
        <h3 className="font-heading text-xl font-bold text-ink mb-2 group-hover:text-red transition-colors">
          {service.title}
        </h3>
        <p className="text-slate text-sm leading-relaxed mb-6">
          {service.summary}
        </p>
      </div>

      {/* Link */}
      <Link
        href={`/services/${service.slug}`}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-red group-hover:gap-2.5 transition-all focus:outline-none focus:ring-2 focus:ring-red focus:ring-offset-2 rounded"
      >
        <span>Explore service</span>
        <ArrowRight className="w-4 h-4" aria-hidden="true" />
      </Link>
    </div>
  );
}
