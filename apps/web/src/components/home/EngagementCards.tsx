import React from 'react';
import { Container } from '../ui/Container';
import { SectionHeader } from '../ui/SectionHeader';
import { Button } from '../ui/Button';
import { Check } from 'lucide-react';
import type { HomeEngagementSetting } from '@site/shared';

export interface EngagementCardsProps {
  engagement: HomeEngagementSetting;
}

export function EngagementCards({ engagement }: EngagementCardsProps) {
  return (
    <section className="py-20 sm:py-28 bg-white border-y border-border" aria-labelledby="engagement-heading">
      <Container>
        <SectionHeader
          monoLabel="COLLABORATION"
          headingRegular="Engagement"
          headingItalic="Models"
          description="Flexible partnership structures designed for early-stage teams and established engineering organizations alike."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {engagement.cards.map((card) => (
            <div
              key={card.name}
              className="p-6 rounded-xl bg-surface/40 border border-border hover:border-slate/40 transition-all flex flex-col justify-between"
            >
              <div>
                <h3 className="font-heading text-xl font-bold text-ink mb-2">
                  {card.name}
                </h3>
                <p className="text-slate text-sm leading-relaxed mb-6">
                  {card.description}
                </p>

                <div className="border-t border-border/60 pt-4 mb-6">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate mb-3">
                    Deliverables
                  </div>
                  <ul className="space-y-2">
                    {card.bullets.map((bullet, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-ink">
                        <Check className="w-3.5 h-3.5 text-red mt-0.5 flex-shrink-0" aria-hidden="true" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-border/60">
                <Button href="/contact" variant="secondary" size="sm" className="w-full justify-center">
                  {card.ctaLabel}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}
