import React from 'react';

export interface SectionHeaderProps {
  monoLabel?: string;
  headingRegular: string;
  headingItalic?: string;
  headingSuffix?: string;
  description?: string;
  align?: 'left' | 'center';
  className?: string;
}

export function SectionHeader({
  monoLabel,
  headingRegular,
  headingItalic,
  headingSuffix,
  description,
  align = 'center',
  className = '',
}: SectionHeaderProps) {
  const alignmentClass = align === 'center' ? 'text-center mx-auto' : 'text-left';

  return (
    <div className={`max-w-3xl mb-12 md:mb-16 ${alignmentClass} ${className}`.trim()}>
      {monoLabel && (
        <span className="inline-block text-xs font-mono uppercase tracking-[0.08em] text-red font-semibold mb-3">
          {monoLabel}
        </span>
      )}
      <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold tracking-tight text-ink leading-tight">
        {headingRegular}{' '}
        {headingItalic && (
          <span className="font-serif italic font-normal text-red">
            {headingItalic}
          </span>
        )}
        {headingSuffix && ` ${headingSuffix}`}
      </h2>
      {description && (
        <p className="mt-4 text-base md:text-lg text-slate leading-relaxed">
          {description}
        </p>
      )}
    </div>
  );
}
