import React from 'react';
import { RepeatableList } from '../../components/common/index.js';
import { generateClientId, type RepeatableTitleTextItem } from '../serviceFormUtils.js';

export interface ProcessStepsSectionProps {
  items: RepeatableTitleTextItem[];
  errorMessage?: string;
  fieldErrors: Record<string, string>;
  onChange: (items: RepeatableTitleTextItem[]) => void;
}

export function ProcessStepsSection({
  items,
  errorMessage,
  fieldErrors,
  onChange,
}: ProcessStepsSectionProps): React.JSX.Element {
  return (
    <RepeatableList<RepeatableTitleTextItem>
      title="Process Steps"
      itemLabel="process step"
      description="Chronological phases of engagement (up to 8 steps, numbered)."
      items={items}
      onItemsChange={onChange}
      createDefaultItem={() => ({ _clientId: generateClientId(), title: '', text: '' })}
      getItemId={(item) => item._clientId}
      maxItems={8}
      itemHeading={(_, idx) => `Step ${idx + 1}`}
      errorMessage={errorMessage}
      renderItem={(item, index, onUpdate) => (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor={`field-processSteps-${index}-title`}
              className="block text-xs font-medium text-slate mb-1"
            >
              Step Title (max 60 chars)
            </label>
            <input
              id={`field-processSteps-${index}-title`}
              type="text"
              value={item.title}
              maxLength={60}
              onChange={(e) => onUpdate({ ...item, title: e.target.value })}
              placeholder="e.g. Discovery & Scoping"
              className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                fieldErrors[`processSteps.${index}.title`] ? 'border-danger-text' : 'border-border'
              }`}
            />
            {fieldErrors[`processSteps.${index}.title`] && (
              <p className="text-xs text-danger-text mt-1" role="alert">
                {fieldErrors[`processSteps.${index}.title`]}
              </p>
            )}
          </div>
          <div className="md:col-span-2">
            <label
              htmlFor={`field-processSteps-${index}-text`}
              className="block text-xs font-medium text-slate mb-1"
            >
              Step Description (max 300 chars)
            </label>
            <textarea
              id={`field-processSteps-${index}-text`}
              rows={2}
              value={item.text}
              maxLength={300}
              onChange={(e) => onUpdate({ ...item, text: e.target.value })}
              placeholder="e.g. We outline engagement parameters, goals, and communication channels."
              className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                fieldErrors[`processSteps.${index}.text`] ? 'border-danger-text' : 'border-border'
              }`}
            />
            {fieldErrors[`processSteps.${index}.text`] && (
              <p className="text-xs text-danger-text mt-1" role="alert">
                {fieldErrors[`processSteps.${index}.text`]}
              </p>
            )}
          </div>
        </div>
      )}
    />
  );
}
