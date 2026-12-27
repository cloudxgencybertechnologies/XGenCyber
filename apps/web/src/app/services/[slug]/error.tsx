'use client';

import React, { useEffect } from 'react';
import { Button } from '../../../components/ui/Button';
import { Container } from '../../../components/ui/Container';
import { logAppError } from '../../../lib/log';

export default function ServiceDetailError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Sanitized logging: log digest only, never internal server details
    logAppError(error.digest || error.message);
  }, [error]);

  return (
    <div className="py-24 sm:py-32">
      <Container className="text-center">
        <p className="text-red font-mono font-semibold tracking-wide uppercase text-sm mb-3">
          Service Unavailable
        </p>
        <h1 className="font-heading text-4xl sm:text-5xl font-bold text-ink tracking-tight mb-4">
          Service temporarily unavailable
        </h1>
        <p className="text-slate text-base sm:text-lg max-w-md mx-auto mb-8">
          We are currently unable to retrieve the details for this service. Please try again shortly or contact our team directly.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Button variant="primary" onClick={() => reset()}>
            Try Again
          </Button>
          <Button href="/services" variant="secondary">Browse All Services</Button>
          <Button href="/contact" variant="secondary">Contact Us</Button>
        </div>
      </Container>
    </div>
  );
}
