import React, { useId } from 'react';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: React.ReactNode;
  error?: string;
  required?: boolean;
}

export function Checkbox({
  id: customId,
  label,
  error,
  required,
  className = '',
  ...props
}: CheckboxProps) {
  const generatedId = useId();
  const inputId = customId || generatedId;
  const errorId = error ? `${inputId}-error` : undefined;

  return (
    <div className="w-full">
      <label
        htmlFor={inputId}
        className="inline-flex items-center min-h-[44px] gap-3 cursor-pointer select-none"
      >
        <input
          type="checkbox"
          id={inputId}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={errorId}
          className={`w-5 h-5 rounded border border-border text-red focus:ring-2 focus:ring-red focus:outline-none transition-colors cursor-pointer disabled:opacity-50 ${className}`.trim()}
          {...props}
        />
        <span className="text-sm text-ink font-normal leading-normal">
          {label}
          {required && (
            <span className="ml-1 text-slate font-normal" aria-hidden="true">
              * (required)
            </span>
          )}
        </span>
      </label>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-danger-text font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
