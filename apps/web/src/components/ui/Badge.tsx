import React from 'react';

export type BadgeVariant =
  | 'info'
  | 'warn'
  | 'danger'
  | 'success'

  | 'silver-soft' | 'red-soft';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
  info: 'bg-info-bg text-info-text border-info-text/20',
  warn: 'bg-warn-bg text-warn-text border-warn-text/20',
  danger: 'bg-danger-bg text-danger-text border-danger-text/20',
  success: 'bg-success-bg text-success-text border-success-text/20',

  'silver-soft': 'bg-silver-soft text-ink border-border',
  'red-soft': 'bg-red-soft text-red border-red/20',
};

export function Badge({
  variant = 'silver-soft',
  children,
  className = '',
  ...props
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-badge text-xs font-mono font-medium border ${variantStyles[variant]} ${className}`.trim()}
      {...props}
    >
      {children}
    </span>
  );
}
