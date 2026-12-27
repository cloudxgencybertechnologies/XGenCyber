import React from 'react';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';

export default function NotFound() {
  return (
    <div className="py-24 sm:py-32">
      <Container className="text-center">
        <p className="text-red font-mono font-semibold tracking-wide uppercase text-sm mb-3">
          404 Error
        </p>
        <h1 className="font-heading text-4xl sm:text-5xl font-bold text-ink tracking-tight mb-4">
          Page not found
        </h1>
        <p className="text-slate text-base sm:text-lg max-w-md mx-auto mb-8">
          The requested page could not be found or has been moved.
        </p>
        <Button href="/" variant="primary">Return Home</Button>
      </Container>
    </div>
  );
}
