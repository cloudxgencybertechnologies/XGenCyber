import React from 'react';
import Link from '../AppLink';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'link' | 'outlineInverse';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  href?: string;
  className?: string;
  children: React.ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-red text-white hover:bg-red-hover border border-transparent shadow-xs active:translate-y-px',
  secondary:
    'bg-white text-ink hover:bg-surface border border-border shadow-xs active:translate-y-px',
  ghost:
    'bg-transparent text-ink hover:bg-silver-soft border border-transparent active:translate-y-px',
  link:
    'bg-transparent text-red hover:underline p-0 border-none font-medium',
  outlineInverse:
    'bg-transparent text-white hover:bg-white/10 border border-white/40 active:translate-y-px',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'text-xs px-3 py-1.5 rounded-btn min-h-[36px] min-w-[36px]',
  md: 'text-sm px-4 py-2 rounded-btn min-h-[44px] min-w-[44px]',
  lg: 'text-base px-6 py-3 rounded-btn min-h-[48px] min-w-[48px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  href,
  className = '',
  children,
  ...props
}: ButtonProps) {
  const baseClasses =
    'inline-flex items-center justify-center font-medium transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none';
  const combinedClasses = `${baseClasses} ${variantStyles[variant]} ${variant !== 'link' ? sizeStyles[size] : ''} ${className}`.trim();

  if (href) {
    return (
      <Link href={href} className={combinedClasses}>
        {children}
      </Link>
    );
  }

  return (
    <button className={combinedClasses} {...props}>
      {children}
    </button>
  );
}
