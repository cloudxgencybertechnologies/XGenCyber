import React from 'react';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label: string;
  error?: string;
  helperText?: string;
  showCount?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      id,
      label,
      error,
      helperText,
      required,
      showCount = false,
      maxLength,
      className = '',
      value,
      defaultValue,
      ...rest
    },
    ref,
  ) => {
    const describedBy = error
      ? `${id}-error`
      : helperText
        ? `${id}-helper`
        : undefined;

    // Support counting for both controlled and initial defaultValue
    const currentLength = typeof value === 'string'
      ? value.length
      : typeof defaultValue === 'string'
        ? defaultValue.length
        : 0;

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
        <textarea
          ref={ref}
          id={id}
          required={required}
          maxLength={maxLength}
          value={value}
          defaultValue={defaultValue}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`w-full min-h-[44px] px-3.5 py-2 text-sm font-sans bg-white text-ink border rounded-[var(--radius-btn)] transition-colors resize-y focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 ${
            error
              ? 'border-danger-text focus-visible:outline-danger-text'
              : 'border-border hover:border-slate/50'
          } ${className}`}
          {...rest}
        />
        <div className="flex items-center justify-between text-xs text-slate gap-2">
          {error ? (
            <p id={`${id}-error`} role="alert" className="text-danger-text font-medium">
              {error}
            </p>
          ) : helperText ? (
            <p id={`${id}-helper`}>{helperText}</p>
          ) : (
            <span />
          )}
          {(showCount || maxLength !== undefined) && maxLength ? (
            <span className="shrink-0 font-mono text-slate">
              {currentLength} / {maxLength}
            </span>
          ) : null}
        </div>
      </div>
    );
  },
);

Textarea.displayName = 'Textarea';
