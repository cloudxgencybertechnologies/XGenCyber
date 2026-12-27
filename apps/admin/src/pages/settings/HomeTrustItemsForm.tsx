import React from 'react';
import { TextField } from '../../components/common/TextField.js';

export type HomeTrustItemsFormData = [string, string, string, string];

export interface HomeTrustItemsFormProps {
  data: HomeTrustItemsFormData;
  onChange: (updated: HomeTrustItemsFormData) => void;
  fieldErrors: Record<string, string>;
}

export function sanitizeTrustItemsSetting(form: unknown): [string, string, string, string] {
  if (Array.isArray(form)) {
    return [
      typeof form[0] === 'string' ? form[0].trim() : '',
      typeof form[1] === 'string' ? form[1].trim() : '',
      typeof form[2] === 'string' ? form[2].trim() : '',
      typeof form[3] === 'string' ? form[3].trim() : '',
    ];
  }
  return ['', '', '', ''];
}

export function HomeTrustItemsForm({
  data,
  onChange,
  fieldErrors,
}: HomeTrustItemsFormProps): React.JSX.Element {
  const items: [string, string, string, string] = Array.isArray(data) && data.length === 4
    ? [data[0] || '', data[1] || '', data[2] || '', data[3] || '']
    : ['', '', '', ''];

  const handleChange = (index: 0 | 1 | 2 | 3, value: string) => {
    const updated: [string, string, string, string] = [...items];
    updated[index] = value;
    onChange(updated);
  };

  const labels = [
    'First Trust Statement (Hero Left)',
    'Second Trust Statement (Hero Center-Left)',
    'Third Trust Statement (Hero Center-Right)',
    'Fourth Trust Statement (Hero Right)',
  ];

  return (
    <div className="space-y-6">
      <div className="p-4 bg-cream/40 rounded-[var(--radius-card)] border border-border text-xs text-slate">
        These four trust badges are displayed in a fixed layout across the homepage below the hero headline. All four items are required (max 60 characters each).
      </div>

      <div className="space-y-4">
        {([0, 1, 2, 3] as const).map((idx) => {
          const error = fieldErrors[String(idx)] || fieldErrors[`items.${idx}`];
          return (
            <TextField
              key={idx}
              id={`field-${idx}`}
              label={`Trust Item #${idx + 1}`}
              required
              maxLength={60}
              value={items[idx]}
              onChange={(e) => handleChange(idx, e.target.value)}
              error={error}
              helperText={`${labels[idx]} (max 60 characters).`}
            />
          );
        })}
      </div>
    </div>
  );
}
