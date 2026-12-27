import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      isLoading = false,
      disabled,
      className = '',
      children,
      type = 'button',
      ...rest
    },
    ref,
  ) => {
    let variantClasses = '';
    switch (variant) {
      case 'primary':
        variantClasses =
          'bg-blue text-white hover:bg-blue-hover active:bg-blue-hover disabled:bg-slate/40 disabled:text-white/80';
        break;
      case 'secondary':
        variantClasses =
          'bg-white text-ink border border-border hover:bg-cream active:bg-cream disabled:bg-cream disabled:text-slate';
        break;
      case 'danger':
        variantClasses =
          'bg-danger-bg text-danger-text border border-danger-text/30 hover:bg-danger-text hover:text-white active:bg-danger-text active:text-white disabled:opacity-50';
        break;
      case 'ghost':
        variantClasses =
          'bg-transparent text-slate hover:text-ink hover:bg-cream active:bg-cream disabled:opacity-50';
        break;
    }

    const baseClasses =
      'inline-flex items-center justify-center font-medium font-sans text-sm rounded-[var(--radius-btn)] px-4 py-2 min-h-[44px] min-w-[44px] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 disabled:cursor-not-allowed select-none';

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        aria-busy={isLoading ? 'true' : undefined}
        className={`${baseClasses} ${variantClasses} ${className}`}
        {...rest}
      >
        {isLoading ? (
          <span className="inline-flex items-center gap-2">
            <svg
              className="animate-spin h-4 w-4 text-current"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            <span>{children}</span>
          </span>
        ) : (
          children
        )}
      </button>
    );
  },
);

Button.displayName = 'Button';
