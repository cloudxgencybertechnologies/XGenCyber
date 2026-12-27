import React from 'react';

export interface SectionProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
  className?: string;
  id?: string;
}

export function Section({
  children,
  className = '',
  id,
  ...props
}: SectionProps) {
  return (
    <section
      id={id}
      className={`py-16 md:py-28 w-full ${className}`.trim()}
      {...props}
    >
      {children}
    </section>
  );
}
