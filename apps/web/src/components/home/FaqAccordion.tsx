'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { PublicFaq } from '@site/shared';

export interface FaqItem {
  id?: string;
  question: string;
  answer: string;
}

export interface FaqAccordionProps {
  faqs: (PublicFaq | FaqItem)[];
  initialOpenIndex?: number | null;
}

export function FaqAccordion({ faqs, initialOpenIndex = 0 }: FaqAccordionProps) {
  // Store set of open indices (or single open index)
  const [openIndex, setOpenIndex] = useState<number | null>(initialOpenIndex);

  const toggleIndex = (index: number) => {
    setOpenIndex((prev) => (prev === index ? null : index));
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {faqs.map((faq, idx) => {
        const isOpen = openIndex === idx;
        const questionId = `faq-question-${idx}`;
        const answerId = `faq-answer-${idx}`;

        return (
          <div
            key={faq.id || idx}
            className="rounded-xl border border-border bg-white overflow-hidden transition-colors"
          >
            <h3>
              <button
                type="button"
                id={questionId}
                aria-expanded={isOpen}
                aria-controls={answerId}
                onClick={() => toggleIndex(idx)}
                className="w-full flex items-center justify-between p-6 text-left font-heading text-lg font-bold text-ink hover:text-red transition-colors focus:outline-none focus:ring-2 focus:ring-red focus:ring-inset"
              >
                <span>{faq.question}</span>
                <ChevronDown
                  className={`w-5 h-5 text-slate flex-shrink-0 transition-transform duration-200 ${
                    isOpen ? 'rotate-180 text-red' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </h3>

            {/* Answer is always in the server-rendered HTML markup for SEO and accessibility */}
            <div
              id={answerId}
              role="region"
              aria-labelledby={questionId}
              className={`px-6 pb-6 text-slate text-sm leading-relaxed ${
                isOpen ? 'block' : 'hidden'
              }`}
            >
              <p>{faq.answer}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
