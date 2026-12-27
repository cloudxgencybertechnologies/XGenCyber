import React from 'react';
import { Container } from '../ui/Container';
import { SectionHeader } from '../ui/SectionHeader';
import { FaqAccordion } from './FaqAccordion';
import type { PublicFaq } from '@site/shared';

export interface FaqSectionProps {
  faqs: PublicFaq[];
}

export function FaqSection({ faqs }: FaqSectionProps) {
  return (
    <section className="py-20 sm:py-28 bg-surface" aria-labelledby="faq-heading">
      <Container>
        <SectionHeader
          monoLabel="COMMON QUESTIONS"
          headingRegular="Frequently Asked"
          headingItalic="Questions"
          description="Details on scoping, methodology, and what to expect during an assessment."
        />

        <FaqAccordion faqs={faqs} />
      </Container>
    </section>
  );
}
