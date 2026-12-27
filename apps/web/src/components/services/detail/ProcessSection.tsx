import React from 'react';
import { StepCard } from './StepCard';

export interface ProcessStep {
  stepNumber?: number;
  title: string;
  text: string;
}

export interface ProcessSectionProps {
  steps: ProcessStep[];
}

export function ProcessSection({ steps }: ProcessSectionProps) {
  if (!steps || steps.length === 0) {
    return null;
  }

  const useArrows = steps.length <= 4;
  const gridColsClass = useArrows
    ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4'
    : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';

  return (
    <section aria-labelledby="process-heading">
      <div className="mb-8">
        <span className="text-xs font-mono font-bold uppercase tracking-wider text-red mb-2 block">
          Engagement Flow
        </span>
        <h2
          id="process-heading"
          className="font-heading text-2xl sm:text-3xl font-bold text-ink"
        >
          Engagement Process
        </h2>
      </div>

      <div className={`grid ${gridColsClass} gap-6`}>
        {steps.map((step, idx) => (
          <StepCard
            key={idx}
            stepNumber={step.stepNumber ?? idx + 1}
            title={step.title}
            description={step.text}
            isLast={idx === steps.length - 1}
            showArrow={useArrows}
          />
        ))}
      </div>
    </section>
  );
}
