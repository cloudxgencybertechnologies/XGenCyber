import React from 'react';
import { StepCard } from './StepCard';

export interface MethodologyStep {
  name: string;
  description: string;
}

export interface MethodologySectionProps {
  steps: MethodologyStep[];
}

export function MethodologySection({ steps }: MethodologySectionProps) {
  if (!steps || steps.length === 0) {
    return null;
  }

  const useArrows = steps.length <= 4;
  const gridColsClass = useArrows
    ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4'
    : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  return (
    <section aria-labelledby="methodology-heading">
      <div className="mb-8">
        <span className="text-xs font-mono font-bold uppercase tracking-wider text-red mb-2 block">
          Execution Approach
        </span>
        <h2
          id="methodology-heading"
          className="font-heading text-2xl sm:text-3xl font-bold text-ink"
        >
          Our Methodology
        </h2>
      </div>

      <div className={`grid ${gridColsClass} gap-6`}>
        {steps.map((step, idx) => (
          <StepCard
            key={idx}
            stepNumber={idx + 1}
            title={step.name}
            description={step.description}
            isLast={idx === steps.length - 1}
            showArrow={useArrows}
          />
        ))}
      </div>
    </section>
  );
}
