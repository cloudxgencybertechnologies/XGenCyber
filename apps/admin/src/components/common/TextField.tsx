import React from 'react';

export interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
  helperText?: string;
}

export const TextField = React.forwardRef<HTMLInputElement, TextFieldProps>(
  (
    {
      id,
      label,
      error,
      helperText,
      required,
      className = '',
      type = 'text',
      ...rest
    },
    ref,
  ) => {
    const describedBy = error
      ? `${id}-error`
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
        <input
          ref={ref}
          id={id}
          type={type}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`w-full min-h-[44px] px-3.5 py-2 text-sm font-sans bg-white text-ink border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 ${
            error
              ? 'border-danger-text focus-visible:outline-danger-text'
              : 'border-border hover:border-slate/50'
          } ${className}`}
          {...rest}
        />
        {error ? (
          <p id={`${id}-error`} role="alert" className="text-xs text-danger-text font-medium">
            {error}
          </p>
        ) : helperText ? (
          <p id={`${id}-helper`} className="text-xs text-slate">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  },
);

TextField.displayName = 'TextField';
