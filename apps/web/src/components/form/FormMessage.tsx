import React from 'react';

export interface FormMessageProps {
  type?: 'error' | 'success' | 'info';
  children: React.ReactNode;
  id?: string;
  className?: string;
}

const messageStyles: Record<'error' | 'success' | 'info', string> = {
  error: 'bg-danger-bg text-danger-text border border-danger-text/20',
  success: 'bg-success-bg text-success-text border border-success-text/20',
  info: 'bg-info-bg text-info-text border border-info-text/20',
};

export function FormMessage({
  type = 'info',
  children,
  id,
  className = '',
}: FormMessageProps) {
  const isAlert = type === 'error';

  return (
    <div
      id={id}
      role={isAlert ? 'alert' : 'status'}
      aria-live={isAlert ? 'assertive' : 'polite'}
      className={`p-3.5 rounded-btn text-sm font-medium leading-relaxed ${messageStyles[type]} ${className}`.trim()}
    >
      {children}
    </div>
  );
}
