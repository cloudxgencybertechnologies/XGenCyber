import React from 'react';

export interface OverviewSectionProps {
  paragraphs: string[];
}

export function OverviewSection({ paragraphs }: OverviewSectionProps) {
  if (!paragraphs || paragraphs.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="overview-heading">
      <h2
        id="overview-heading"
        className="font-heading text-2xl font-bold text-ink mb-6"
      >
        Overview & Objectives
      </h2>
      <div className="space-y-4 text-slate text-base leading-relaxed">
        {paragraphs.map((paragraph, idx) => (
          <p key={idx}>{paragraph}</p>
        ))}
      </div>
    </section>
  );
}
