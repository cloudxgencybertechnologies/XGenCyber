import React from 'react';
import Link from '../AppLink';

export interface ValueCardRowProps {
  as?: 'ul' | 'ol';
  cols?: 1 | 2 | 3 | 4;
  className?: string;
  children: React.ReactNode;
}

const colStyles: Record<1 | 2 | 3 | 4, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 md:grid-cols-2',
  3: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4',
};

export function ValueCardRow({
  as: Component = 'ul',
  cols = 3,
  className = '',
  children,
}: ValueCardRowProps) {
  return (
    <Component
      className={`grid ${colStyles[cols]} gap-6 list-none p-0 m-0 ${className}`.trim()}
    >
      {children}
    </Component>
  );
}

export interface ValueCardProps {
  stepNumber?: string | number;
  icon?: React.ReactNode;
  heading: string;
  text: string;
  href?: string;
  className?: string;
}

export function ValueCard({
  stepNumber,
  icon,
  heading,
  text,
  href,
  className = '',
}: ValueCardProps) {
  const innerContent = (
    <>
      <div>
        {stepNumber && (
          <span className="font-mono text-xl sm:text-2xl font-bold text-red mb-3 block">
            {stepNumber}
          </span>
        )}
        {icon && (
          <div className="w-10 h-10 rounded-lg bg-silver-soft flex items-center justify-center text-red mb-4 flex-shrink-0">
            {icon}
          </div>
        )}
        <h3 className="font-heading text-lg sm:text-xl font-bold text-ink mb-2">
          {heading}
        </h3>
        <p className="text-slate text-sm leading-relaxed">
          {text}
        </p>
      </div>

      {/* Wireframe W2 bottom accent bar (active on hover/focus-within) */}
      <span
        aria-hidden="true"
        className="absolute bottom-0 left-0 right-0 h-1 bg-transparent group-hover:bg-red group-focus-within:bg-red transition-colors pointer-events-none"
      />
    </>
  );

  const baseContainerClasses = `group relative p-6 rounded-xl bg-white border border-border transition-all duration-200 hover:bg-surface/70 focus-within:bg-surface/70 hover:shadow-xs flex flex-col justify-between overflow-hidden ${className}`.trim();

  if (href) {
    return (
      <li className={baseContainerClasses}>
        <Link
          href={href}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red focus-visible:ring-offset-2 rounded-lg -m-2 p-2 block h-full flex flex-col justify-between"
        >
          {innerContent}
        </Link>
      </li>
    );
  }

  return <li className={baseContainerClasses}>{innerContent}</li>;
}
