import React from 'react';

export interface StandardsSectionProps {
  standards: string[];
}

export function StandardsSection({ standards }: StandardsSectionProps) {
  if (!standards || standards.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="standards-heading">
      <h2
        id="standards-heading"
        className="font-heading text-2xl font-bold text-ink mb-4"
      >
        Standards & Methodologies
      </h2>
      <div className="flex flex-wrap gap-2">
        {standards.map((standard, idx) => (
          <span
            key={idx}
            className="font-mono text-xs font-medium text-ink bg-surface px-3 py-1.5 rounded border border-border"
          >
            {standard}
          </span>
        ))}
      </div>
    </section>
  );
}
