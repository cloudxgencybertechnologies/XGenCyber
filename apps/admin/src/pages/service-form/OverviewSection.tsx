import React from 'react';
import { RepeatableList } from '../../components/common/index.js';
import { generateClientId, type RepeatableTextItem } from '../serviceFormUtils.js';

export interface OverviewSectionProps {
  items: RepeatableTextItem[];
  errorMessage?: string;
  fieldErrors: Record<string, string>;
  onChange: (items: RepeatableTextItem[]) => void;
}

export function OverviewSection({
  items,
  errorMessage,
  fieldErrors,
  onChange,
}: OverviewSectionProps): React.JSX.Element {
  return (
    <RepeatableList<RepeatableTextItem>
      title="Overview"
      itemLabel="paragraph"
      description="Detailed multi-paragraph explanation of this service (1–4 paragraphs, up to 800 chars each)."
      items={items}
      onItemsChange={onChange}
      createDefaultItem={() => ({ _clientId: generateClientId(), text: '' })}
      getItemId={(item) => item._clientId}
      minItems={1}
      maxItems={4}
      errorMessage={errorMessage}
      renderItem={(item, index, onUpdate) => (
        <div>
          <label
            htmlFor={`field-overview-${index}`}
            className="block text-xs font-medium text-slate mb-1"
          >
            Overview Paragraph {index + 1} <span className="text-danger-text">(required)</span>
          </label>
          <textarea
            id={`field-overview-${index}`}
            rows={3}
            value={item.text}
            onChange={(e) => onUpdate({ ...item, text: e.target.value })}
            maxLength={800}
            className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
              fieldErrors[`overview.${index}`] ? 'border-danger-text' : 'border-border'
            }`}
          />
          <div className="flex justify-between items-center mt-1">
            <span className="text-xs text-slate">Max 800 characters</span>
            <span className="text-xs text-slate">{item.text.length}/800</span>
          </div>
          {fieldErrors[`overview.${index}`] && (
            <p className="text-xs text-danger-text mt-1" role="alert">
              {fieldErrors[`overview.${index}`]}
            </p>
          )}
        </div>
      )}
    />
  );
}
