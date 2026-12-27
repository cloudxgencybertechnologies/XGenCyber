import React from 'react';
import { Users, Building2, Shield, Cpu } from 'lucide-react';

const AUDIENCE_ICONS = [Users, Building2, Shield, Cpu] as const;

export interface AudienceItem {
  title: string;
  text: string;
}

export interface AudienceSectionProps {
  items: AudienceItem[];
}

export function AudienceSection({ items }: AudienceSectionProps) {
  if (!items || items.length === 0) {
    return null;
  }

  const gridClass =
    items.length === 1
      ? 'grid grid-cols-1 max-w-md mx-auto'
      : items.length === 2
        ? 'grid grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto'
        : items.length === 3
          ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-5xl mx-auto'
          : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 max-w-6xl mx-auto';

  return (
    <section aria-labelledby="audience-heading">
      <div className="text-center max-w-2xl mx-auto mb-10">
        <span className="text-xs font-bold uppercase tracking-wider text-red mb-2 block">
          Target Audience
        </span>
        <h2
          id="audience-heading"
          className="font-heading text-2xl sm:text-3xl font-bold text-ink"
        >
          Who This Is For
        </h2>
      </div>

      <div className={`${gridClass} gap-6`}>
        {items.map((item, idx) => {
          const Icon = AUDIENCE_ICONS[idx % AUDIENCE_ICONS.length] ?? Users;
          return (
            <div
              key={idx}
              className="p-6 rounded-xl bg-white border border-border shadow-xs flex flex-col items-center text-center"
            >
              <div
                className="w-12 h-12 rounded-full bg-silver-soft flex items-center justify-center text-red mb-4 flex-shrink-0"
                aria-hidden="true"
              >
                <Icon className="w-6 h-6" />
              </div>
              <h3 className="font-heading text-lg font-bold text-ink mb-2">
                {item.title}
              </h3>
              <p className="text-slate text-sm leading-relaxed">
                {item.text}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
