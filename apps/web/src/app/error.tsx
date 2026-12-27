'use client';

import React, { useEffect } from 'react';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { logAppError } from '../lib/log';

export default function Error({
  error,
  retry,
  reset,
}: {
  error: Error & { digest?: string };
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    // Sanitized log: log digest or error name/message, never credentials or sensitive bodies
    logAppError(error.digest || error.message);
  }, [error]);

  const handleRetry = () => {
    if (retry) {
      retry();
    } else if (reset) {
      reset();
    } else {
      window.location.reload();
    }
  };

  return (
    <div className="py-24 sm:py-32">
      <Container className="text-center">
        <p className="text-danger-text font-mono font-semibold tracking-wide uppercase text-sm mb-3">
          Application Error
        </p>
        <h1 className="font-heading text-4xl sm:text-5xl font-bold text-ink tracking-tight mb-4">
          Something went wrong
        </h1>
        <p className="text-slate text-base sm:text-lg max-w-md mx-auto mb-8">
          An unexpected error occurred while processing your request. Please try again.
        </p>
        <Button variant="primary" onClick={handleRetry}>
          Try Again
        </Button>
      </Container>
    </div>
  );
}
