import React from 'react';
import { Container } from './Container';

export interface SplitHeroProps {
  content: React.ReactNode;
  media: React.ReactNode;
  reverse?: boolean;
  className?: string;
  id?: string;
  'aria-labelledby'?: string;
}

export function SplitHero({
  content,
  media,
  reverse = false,
  className = '',
  id,
  'aria-labelledby': ariaLabelledby,
}: SplitHeroProps) {
  return (
    <section
      id={id}
      aria-labelledby={ariaLabelledby}
      className={`py-16 lg:py-28 overflow-hidden ${className}`.trim()}
    >
      <Container>
        <div className="grid grid-cols-1 lg:grid-cols-2 items-center gap-10 lg:gap-12">
          {/* Content slot: always first on mobile */}
          <div data-slot="content" className="w-full">
            {content}
          </div>

          {/* Media slot: stacked after content on mobile, optionally first on desktop if reversed */}
          <div
            data-slot="media"
            className={`w-full flex justify-center lg:justify-end ${reverse ? 'lg:order-first' : ''}`.trim()}
          >
            {media}
          </div>
        </div>
      </Container>
    </section>
  );
}
