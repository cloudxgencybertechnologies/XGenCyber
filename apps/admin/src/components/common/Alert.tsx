import React from 'react';

export interface AlertProps {
  variant?: 'info' | 'success' | 'warn' | 'danger';
  children: React.ReactNode;
  className?: string;
}

export const Alert: React.FC<AlertProps> = ({
  variant = 'info',
  children,
  className = '',
}) => {
  const role = variant === 'danger' ? 'alert' : 'status';

  let colorClasses: string;
  switch (variant) {
    case 'danger':
      colorClasses = 'bg-danger-bg text-danger-text border-danger-text/25';
      break;
    case 'warn':
      colorClasses = 'bg-warn-bg text-warn-text border-warn-text/25';
      break;
    case 'success':
      colorClasses = 'bg-success-bg text-success-text border-success-text/25';
      break;
    case 'info':
    default:
      colorClasses = 'bg-info-bg text-info-text border-info-text/25';
      break;
  }

  return (
    <div
      role={role}
      className={`p-3.5 text-sm font-sans rounded-[var(--radius-btn)] border ${colorClasses} ${className}`}
    >
      {children}
    </div>
  );
};
