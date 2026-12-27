import React from 'react';
import { RepeatableList } from '../../components/common/index.js';
import { generateClientId, type RepeatableTextItem } from '../serviceFormUtils.js';

export interface StandardsSectionProps {
  items: RepeatableTextItem[];
  errorMessage?: string;
  fieldErrors: Record<string, string>;
  onChange: (items: RepeatableTextItem[]) => void;
}

export function StandardsSection({
  items,
  errorMessage,
  fieldErrors,
  onChange,
}: StandardsSectionProps): React.JSX.Element {
  return (
    <RepeatableList<RepeatableTextItem>
      title="Standards"
      itemLabel="standard"
      description="Compliance frameworks, benchmarks or regulations (up to 10 items, max 40 chars each)."
      items={items}
      onItemsChange={onChange}
      createDefaultItem={() => ({ _clientId: generateClientId(), text: '' })}
      getItemId={(item) => item._clientId}
      maxItems={10}
      errorMessage={errorMessage}
      renderItem={(item, index, onUpdate) => (
        <div>
          <input
            id={`field-standards-${index}`}
            type="text"
            value={item.text}
            maxLength={40}
            onChange={(e) => onUpdate({ ...item, text: e.target.value })}
            placeholder="e.g. NIST SP 800-115, OWASP ASVS"
            aria-label={`Standard ${index + 1}`}
            className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
              fieldErrors[`standards.${index}`] ? 'border-danger-text' : 'border-border'
            }`}
          />
          {fieldErrors[`standards.${index}`] && (
            <p className="text-xs text-danger-text mt-1" role="alert">
              {fieldErrors[`standards.${index}`]}
            </p>
          )}
        </div>
      )}
    />
  );
}
