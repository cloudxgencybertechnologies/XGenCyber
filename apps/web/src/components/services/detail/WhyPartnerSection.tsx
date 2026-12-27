import React from 'react';
import { ShieldCheck, CheckCircle2, Target, Layers } from 'lucide-react';

const REASON_ICONS = [ShieldCheck, CheckCircle2, Target, Layers] as const;

export interface WhyPartnerSectionProps {
  whyPartner?: {
    intro?: string | null;
    reasons: Array<{ title: string; supportingLine?: string }>;
  } | null;
  trustItems?: string[];
}

export function WhyPartnerSection({
  whyPartner,
  trustItems,
}: WhyPartnerSectionProps) {
  // If structured whyPartner has >= 1 reason:
  if (whyPartner && whyPartner.reasons && whyPartner.reasons.length > 0) {
    const colClass =
      whyPartner.reasons.length <= 2
        ? 'grid grid-cols-2 max-w-2xl'
        : whyPartner.reasons.length === 3
          ? 'grid grid-cols-2 lg:grid-cols-3'
          : 'grid grid-cols-2 lg:grid-cols-4';

    return (
      <section aria-labelledby="why-partner-heading">
        <div className="mb-8">
          <span className="text-xs font-bold uppercase tracking-wider text-red mb-2 block">
            Why Choose Us
          </span>
          <h2
            id="why-partner-heading"
            className="font-heading text-2xl sm:text-3xl font-bold text-ink mb-4"
          >
            Why Partner With Us
          </h2>
          {whyPartner.intro ? (
            <p className="text-slate text-base sm:text-lg leading-relaxed max-w-3xl">
              {whyPartner.intro}
            </p>
          ) : null}
        </div>

        <div className={`${colClass} gap-4 sm:gap-6`}>
          {whyPartner.reasons.map((reason, idx) => {
            const Icon = REASON_ICONS[idx % REASON_ICONS.length] ?? ShieldCheck;
            return (
              <div
                key={idx}
                className="p-5 sm:p-6 rounded-xl bg-white border border-border shadow-xs flex flex-col"
              >
                <div
                  className="w-10 h-10 rounded-lg bg-silver-soft flex items-center justify-center text-red mb-4 flex-shrink-0"
                  aria-hidden="true"
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-heading text-base sm:text-lg font-bold text-ink mb-2">
                  {reason.title}
                </h3>
                {reason.supportingLine ? (
                  <p className="text-slate text-sm leading-relaxed mt-auto">
                    {reason.supportingLine}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  // Fallback to legacy trustItems (if >= 2 items)
  if (!trustItems || trustItems.length < 2) {
    return null;
  }

  const colClass =
    trustItems.length <= 2
      ? 'grid grid-cols-2 max-w-2xl'
      : trustItems.length === 3
        ? 'grid grid-cols-2 lg:grid-cols-3'
        : 'grid grid-cols-2 lg:grid-cols-4';

  return (
    <section aria-labelledby="why-partner-heading">
      <div className="mb-8">
        <h2
          id="why-partner-heading"
          className="font-heading text-2xl sm:text-3xl font-bold text-ink mb-4"
        >
          Why Organizations Partner With Us
        </h2>
      </div>
      <div className={`${colClass} gap-4 sm:gap-6`}>
        {trustItems.map((item, idx) => {
          const Icon = REASON_ICONS[idx % REASON_ICONS.length] ?? ShieldCheck;
          return (
            <div
              key={idx}
              className="p-5 sm:p-6 rounded-xl bg-white border border-border shadow-xs flex flex-col"
            >
              <div
                className="w-10 h-10 rounded-lg bg-silver-soft flex items-center justify-center text-red mb-4 flex-shrink-0"
                aria-hidden="true"
              >
                <Icon className="w-5 h-5" />
              </div>
              <p className="text-ink text-sm sm:text-base font-medium leading-normal">
                {item}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
