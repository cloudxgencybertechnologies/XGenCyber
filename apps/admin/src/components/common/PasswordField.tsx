import React, { useState } from 'react';

export interface PasswordRuleHint {
  label: string;
  valid: boolean;
}

export interface PasswordFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string;
  label: string;
  error?: string;
  helperText?: string;
  hints?: PasswordRuleHint[];
}

export const PasswordField = React.forwardRef<HTMLInputElement, PasswordFieldProps>(
  (
    {
      id,
      label,
      error,
      helperText,
      required,
      className = '',
      hints,
      ...rest
    },
    ref,
  ) => {
    const [showPassword, setShowPassword] = useState(false);

    const describedBy = error
      ? `${id}-error`
      : hints && hints.length > 0
        ? `${id}-hints`
        : helperText
          ? `${id}-helper`
          : undefined;

    return (
      <div className="flex flex-col gap-1.5 w-full">
        <label
          htmlFor={id}
          className="text-sm font-medium font-sans text-ink flex items-center justify-between"
        >
          <span>{label}</span>
          {required ? (
            <span className="text-xs text-slate font-normal">(required)</span>
          ) : null}
        </label>
        <div className="relative flex items-center w-full">
          <input
            ref={ref}
            id={id}
            type={showPassword ? 'text' : 'password'}
            required={required}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={describedBy}
            className={`w-full min-h-[44px] pl-3.5 pr-12 py-2 text-sm font-sans bg-white text-ink border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 ${
              error
                ? 'border-danger-text focus-visible:outline-danger-text'
                : 'border-border hover:border-slate/50'
            } ${className}`}
            {...rest}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-pressed={showPassword}
            aria-label={showPassword ? 'Hide' : 'Show'}
            className="absolute right-1 top-1 bottom-1 px-3 min-h-[40px] flex items-center justify-center text-xs font-medium font-sans text-slate hover:text-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 rounded"
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>

        {error ? (
          <p id={`${id}-error`} role="alert" className="text-xs text-danger-text font-medium">
            {error}
          </p>
        ) : null}

        {hints && hints.length > 0 ? (
          <ul id={`${id}-hints`} className="text-xs space-y-1 mt-1 text-slate" aria-label="Password requirements">
            {hints.map((hint, idx) => (
              <li
                key={idx}
                className={`flex items-center gap-1.5 ${
                  hint.valid ? 'text-success-text' : 'text-slate'
                }`}
              >
                <span aria-hidden="true">{hint.valid ? '✓' : '•'}</span>
                <span>{hint.label}</span>
              </li>
            ))}
          </ul>
        ) : helperText && !error ? (
          <p id={`${id}-helper`} className="text-xs text-slate">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  },
);

PasswordField.displayName = 'PasswordField';
