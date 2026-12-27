import React from 'react';
import {
  FileText,
  CheckCircle2,
  ShieldCheck,
  Layers,
  ScanSearch,
  Target,
} from 'lucide-react';

const DELIVERABLE_ICONS = [
  FileText,
  CheckCircle2,
  ShieldCheck,
  Layers,
  ScanSearch,
  Target,
] as const;

export interface DeliverableItem {
  title: string;
  description?: string;
}

export interface DeliverablesSectionProps {
  items: Array<string | DeliverableItem>;
}

export function DeliverablesSection({ items }: DeliverablesSectionProps) {
  if (!items || items.length === 0) {
    return null;
  }

  const normalizedItems = items.map((item) => {
    if (typeof item === 'string') {
      return { title: item, description: '' };
    }
    return {
      title: item.title,
      description: item.description ?? '',
    };
  });

  return (
    <section aria-labelledby="deliverables-heading">
      <div className="mb-8">
        <span className="text-xs font-bold uppercase tracking-wider text-red mb-2 block">
          Outputs & Handover
        </span>
        <h2
          id="deliverables-heading"
          className="font-heading text-2xl sm:text-3xl font-bold text-ink"
        >
          What You Will Receive
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {normalizedItems.map((item, idx) => {
          const Icon = DELIVERABLE_ICONS[idx % DELIVERABLE_ICONS.length] ?? FileText;
          return (
            <div
              key={idx}
              className="border border-border bg-white rounded-xl p-5 shadow-xs flex items-start gap-4"
            >
              <div
                className="w-10 h-10 rounded-lg bg-silver-soft flex items-center justify-center text-red flex-shrink-0"
                aria-hidden="true"
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-heading text-base font-bold text-ink mb-1">
                  {item.title}
                </h3>
                {item.description ? (
                  <p className="text-slate text-sm leading-relaxed">
                    {item.description}
                  </p>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
