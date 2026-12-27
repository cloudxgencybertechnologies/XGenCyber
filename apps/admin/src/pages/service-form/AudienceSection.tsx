import React from 'react';
import { RepeatableList } from '../../components/common/index.js';
import { generateClientId, type RepeatableTitleTextItem } from '../serviceFormUtils.js';

export interface AudienceSectionProps {
  items: RepeatableTitleTextItem[];
  errorMessage?: string;
  fieldErrors: Record<string, string>;
  onChange: (items: RepeatableTitleTextItem[]) => void;
}

export function AudienceSection({
  items,
  errorMessage,
  fieldErrors,
  onChange,
}: AudienceSectionProps): React.JSX.Element {
  return (
    <RepeatableList<RepeatableTitleTextItem>
      title="Audience"
      itemLabel="audience group"
      description="Who this service is built for (up to 4 groups)."
      items={items}
      onItemsChange={onChange}
      createDefaultItem={() => ({ _clientId: generateClientId(), title: '', text: '' })}
      getItemId={(item) => item._clientId}
      maxItems={4}
      errorMessage={errorMessage}
      renderItem={(item, index, onUpdate) => (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor={`field-audience-${index}-title`}
              className="block text-xs font-medium text-slate mb-1"
            >
              Role / Persona Title
            </label>
            <input
              id={`field-audience-${index}-title`}
              type="text"
              value={item.title}
              maxLength={60}
              onChange={(e) => onUpdate({ ...item, title: e.target.value })}
              placeholder="e.g. CTOs & CISOs"
              className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                fieldErrors[`audience.${index}.title`] ? 'border-danger-text' : 'border-border'
              }`}
            />
            {fieldErrors[`audience.${index}.title`] && (
              <p className="text-xs text-danger-text mt-1" role="alert">
                {fieldErrors[`audience.${index}.title`]}
              </p>
            )}
          </div>
          <div className="md:col-span-2">
            <label
              htmlFor={`field-audience-${index}-text`}
              className="block text-xs font-medium text-slate mb-1"
            >
              Description
            </label>
            <input
              id={`field-audience-${index}-text`}
              type="text"
              value={item.text}
              maxLength={240}
              onChange={(e) => onUpdate({ ...item, text: e.target.value })}
              placeholder="e.g. Technical leaders requiring continuous security visibility."
              className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                fieldErrors[`audience.${index}.text`] ? 'border-danger-text' : 'border-border'
              }`}
            />
            {fieldErrors[`audience.${index}.text`] && (
              <p className="text-xs text-danger-text mt-1" role="alert">
                {fieldErrors[`audience.${index}.text`]}
              </p>
            )}
          </div>
        </div>
      )}
    />
  );
}
