import React from 'react';
import { Container } from '../ui/Container';
import { SectionHeader } from '../ui/SectionHeader';
import { ValueCardRow, ValueCard } from '../ui/ValueCard';

const processSteps = [
  {
    step: '01',
    title: 'Discovery & Scope',
    description:
      'We define exact system boundaries, testing methodologies, and operational rules of engagement before technical execution begins.',
  },
  {
    step: '02',
    title: 'Technical Assessment',
    description:
      'Hands-on adversary emulation, manual code review, and automated testing across target infrastructure and ML workflows.',
  },
  {
    step: '03',
    title: 'Reporting & Retesting',
    description:
      'Deliver detailed technical findings with reproducible proof-of-concept steps, business impact analysis, and practical fixes.',
  },
  {
    step: '04',
    title: 'Remediation Support',
    description:
      'We validate remediated code and configuration changes to confirm the vulnerability has been closed without unintended regression.',
  },
];

export function ProcessSteps() {
  return (
    <section id="methodology" className="py-20 sm:py-28 bg-white border-y border-border" aria-label="Our Methodology">
      <Container>
        <SectionHeader
          monoLabel="METHODOLOGY"
          headingRegular="Our"
          headingItalic="Methodology"
          description="Every engagement follows a structured lifecycle to ensure clear expectations, minimal operational risk, and actionable results."
        />

        <div className="relative mt-12">
          {/* Subtle decorative connecting line on lg+ */}
          <div aria-hidden="true" className="methodology-connecting-line" />

          <ValueCardRow as="ol" cols={4}>
            {processSteps.map((item) => (
              <ValueCard
                key={item.step}
                stepNumber={item.step}
                heading={item.title}
                text={item.description}
              />
            ))}
          </ValueCardRow>
        </div>
      </Container>
    </section>
  );
}
