import React from 'react';
import { RepeatableList } from '../../components/common/index.js';
import { generateClientId, type RepeatableFaqItem } from '../serviceFormUtils.js';

export interface FaqsSectionProps {
  items: RepeatableFaqItem[];
  errorMessage?: string;
  fieldErrors: Record<string, string>;
  onChange: (items: RepeatableFaqItem[]) => void;
}

export function FaqsSection({
  items,
  errorMessage,
  fieldErrors,
  onChange,
}: FaqsSectionProps): React.JSX.Element {
  return (
    <RepeatableList<RepeatableFaqItem>
      title="FAQs"
      itemLabel="FAQ"
      description="Frequently asked questions specific to this service (up to 8 items)."
      items={items}
      onItemsChange={onChange}
      createDefaultItem={() => ({ _clientId: generateClientId(), question: '', answer: '' })}
      getItemId={(item) => item._clientId}
      maxItems={8}
      errorMessage={errorMessage}
      renderItem={(item, index, onUpdate) => (
        <div className="space-y-3">
          <div>
            <label
              htmlFor={`field-faqs-${index}-question`}
              className="block text-xs font-medium text-slate mb-1"
            >
              Question (max 160 chars)
            </label>
            <input
              id={`field-faqs-${index}-question`}
              type="text"
              value={item.question}
              maxLength={160}
              onChange={(e) => onUpdate({ ...item, question: e.target.value })}
              placeholder="e.g. How disruptive is this assessment to live operations?"
              className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                fieldErrors[`faqs.${index}.question`] ? 'border-danger-text' : 'border-border'
              }`}
            />
            {fieldErrors[`faqs.${index}.question`] && (
              <p className="text-xs text-danger-text mt-1" role="alert">
                {fieldErrors[`faqs.${index}.question`]}
              </p>
            )}
          </div>
          <div>
            <label
              htmlFor={`field-faqs-${index}-answer`}
              className="block text-xs font-medium text-slate mb-1"
            >
              Answer (max 800 chars, multiline allowed)
            </label>
            <textarea
              id={`field-faqs-${index}-answer`}
              rows={3}
              value={item.answer}
              maxLength={800}
              onChange={(e) => onUpdate({ ...item, answer: e.target.value })}
              placeholder="e.g. All activities follow agreed rules of engagement to eliminate downtime risk."
              className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                fieldErrors[`faqs.${index}.answer`] ? 'border-danger-text' : 'border-border'
              }`}
            />
            <div className="flex justify-between items-center mt-1">
              <span className="text-xs text-slate">Max 800 characters</span>
              <span className="text-xs text-slate">{item.answer.length}/800</span>
            </div>
            {fieldErrors[`faqs.${index}.answer`] && (
              <p className="text-xs text-danger-text mt-1" role="alert">
                {fieldErrors[`faqs.${index}.answer`]}
              </p>
            )}
          </div>
        </div>
      )}
    />
  );
}
