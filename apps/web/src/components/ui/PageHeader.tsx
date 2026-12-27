import React from 'react';
import { Container } from './Container';

export interface PageHeaderProps {
  title: string;
  eyebrow?: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  eyebrow,
  description,
  children,
  className = '',
}: PageHeaderProps) {
  return (
    <header className={`py-12 sm:py-16 border-b border-border bg-surface ${className}`.trim()}>
      <Container>
        {eyebrow && (
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-red mb-3">
            {eyebrow}
          </p>
        )}
        <h1 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink mb-4">
          {title}
        </h1>
        {description && (
          <p className="text-slate text-base sm:text-lg leading-relaxed max-w-3xl">
            {description}
          </p>
        )}
        {children && <div className="mt-6">{children}</div>}
      </Container>
    </header>
  );
}
