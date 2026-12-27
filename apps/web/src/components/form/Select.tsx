import React, { useId } from 'react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: SelectOption[];
  error?: string;
  hint?: string;
  required?: boolean;
  placeholder?: string;
}

export function Select({
  id: customId,
  label,
  options,
  error,
  hint,
  required,
  placeholder,
  className = '',
  ...props
}: SelectProps) {
  const generatedId = useId();
  const selectId = customId || generatedId;
  const errorId = error ? `${selectId}-error` : undefined;
  const hintId = hint ? `${selectId}-hint` : undefined;

  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="w-full">
      <label
        htmlFor={selectId}
        className="block text-sm font-medium text-ink mb-1.5"
      >
        {label}
        {required && (
          <span className="ml-1 text-slate font-normal" aria-hidden="true">
            * (required)
          </span>
        )}
      </label>
      <select
        id={selectId}
        required={required}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-btn bg-white border ${
          error ? 'border-danger-text' : 'border-border'
        } text-ink text-sm focus:outline-none focus:ring-2 focus:ring-red focus:border-transparent transition-colors disabled:opacity-50 disabled:bg-surface ${className}`.trim()}
        {...props}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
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
