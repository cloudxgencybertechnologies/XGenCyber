import React from 'react';
import { Container } from '../ui/Container';
import { Button } from '../ui/Button';

export function CtaPanel() {
  return (
    <section className="py-20 sm:py-28 bg-carbon text-white" aria-labelledby="cta-panel-heading">
      <Container>
        <div className="max-w-3xl mx-auto text-center">
          <span className="inline-block font-mono text-xs font-semibold uppercase tracking-widest px-2.5 py-1 rounded bg-red text-white mb-4">
            READY TO BEGIN
          </span>
          <h2
            id="cta-panel-heading"
            className="font-heading text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white mb-6"
          >
            Schedule a Confidential Scoping Call
          </h2>
          <p className="text-silver-soft text-base sm:text-lg leading-relaxed mb-8 max-w-2xl mx-auto">
            Discuss your system boundaries, technical objectives, and engagement timing with our engineering team.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button href="/contact" variant="primary" size="lg">
              Request a Consultation
            </Button>
            <Button href="/services" variant="outlineInverse" size="lg">
              Review Services
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
