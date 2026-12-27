import React from 'react';
import { FaqAccordion } from '../../home/FaqAccordion';

export interface ServiceFaqItem {
  question: string;
  answer: string;
}

export interface ServiceFaqSectionProps {
  faqs: ServiceFaqItem[];
}

export function ServiceFaqSection({ faqs }: ServiceFaqSectionProps) {
  if (!faqs || faqs.length === 0) {
    return null;
  }

  const adaptedFaqs = faqs.map((f, i) => ({
    id: `service-faq-${i}`,
    question: f.question,
    answer: f.answer,
  }));

  return (
    <section aria-labelledby="faq-heading">
      <div className="mb-8">
        <span className="text-xs font-bold uppercase tracking-wider text-red mb-2 block">
          Common Questions
        </span>
        <h2
          id="faq-heading"
          className="font-heading text-2xl sm:text-3xl font-bold text-ink"
        >
          Frequently Asked Questions
        </h2>
      </div>
      <div className="w-full">
        <FaqAccordion faqs={adaptedFaqs} initialOpenIndex={null} />
      </div>
    </section>
  );
}
