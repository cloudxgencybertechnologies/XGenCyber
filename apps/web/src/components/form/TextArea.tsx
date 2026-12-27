import React, { useId } from 'react';

export interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
}

export function TextArea({
  id: customId,
  label,
  error,
  hint,
  required,
  className = '',
  rows = 4,
  ...props
}: TextAreaProps) {
  const generatedId = useId();
  const inputId = customId || generatedId;
  const errorId = error ? `${inputId}-error` : undefined;
  const hintId = hint ? `${inputId}-hint` : undefined;

  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="w-full">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-ink mb-1.5"
      >
        {label}
        {required && (
          <span className="ml-1 text-slate font-normal" aria-hidden="true">
            * (required)
          </span>
        )}
      </label>
      <textarea
        id={inputId}
        rows={rows}
        required={required}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-btn bg-white border ${
          error ? 'border-danger-text' : 'border-border'
        } text-ink text-sm placeholder:text-slate focus:outline-none focus:ring-2 focus:ring-red focus:border-transparent transition-colors disabled:opacity-50 disabled:bg-surface resize-y ${className}`.trim()}
        {...props}
      />
      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-xs text-slate">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-xs text-danger-text font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
