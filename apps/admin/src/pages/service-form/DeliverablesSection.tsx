import React from 'react';
import { RepeatableList } from '../../components/common/index.js';
import { generateClientId, type RepeatableDeliverableItem } from '../serviceFormUtils.js';

export interface DeliverablesSectionProps {
  items: RepeatableDeliverableItem[];
  errorMessage?: string;
  fieldErrors: Record<string, string>;
  onChange: (items: RepeatableDeliverableItem[]) => void;
}

export function DeliverablesSection({
  items,
  errorMessage,
  fieldErrors,
  onChange,
}: DeliverablesSectionProps): React.JSX.Element {
  return (
    <fieldset className="border border-border rounded-lg p-5 bg-white space-y-4">
      <legend className="text-lg font-semibold text-ink px-1">
        <h3>Deliverables</h3>
      </legend>

      <RepeatableList<RepeatableDeliverableItem>
        title=""
        itemLabel="deliverable"
        description="Tangible outputs provided to clients (up to 8 items)."
        items={items}
        onItemsChange={onChange}
        createDefaultItem={() => ({ _clientId: generateClientId(), title: '', description: '', text: '' })}
        getItemId={(item) => item._clientId}
        maxItems={8}
        errorMessage={errorMessage}
        renderItem={(item, index, onUpdate) => (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor={`field-deliverables-${index}-title`}
                className="block text-xs font-medium text-slate mb-1"
              >
                Deliverable {index + 1}
              </label>
              <input
                id={`field-deliverables-${index}-title`}
                type="text"
                value={item.title || item.text || ''}
                maxLength={60}
                onChange={(e) =>
                  onUpdate({
                    ...item,
                    title: e.target.value,
                    text: e.target.value,
                  })
                }
                placeholder="e.g. Executive Summary & Remediation Roadmap"
                aria-label={`Deliverable ${index + 1}`}
                className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                  fieldErrors[`deliverables.${index}.title`] || fieldErrors[`deliverables.${index}`]
                    ? 'border-danger-text'
                    : 'border-border'
                }`}
              />
              <div className="flex justify-end mt-1">
                <span className="text-xs text-slate">
                  {(item.title || item.text || '').length}/60
                </span>
              </div>
              {(fieldErrors[`deliverables.${index}.title`] || fieldErrors[`deliverables.${index}`]) && (
                <p className="text-xs text-danger-text mt-1" role="alert">
                  {fieldErrors[`deliverables.${index}.title`] || fieldErrors[`deliverables.${index}`]}
                </p>
              )}
            </div>
            <div className="md:col-span-2">
              <label
                htmlFor={`field-deliverables-${index}-description`}
                className="block text-xs font-medium text-slate mb-1"
              >
                Deliverable {index + 1} Description
              </label>
              <input
                id={`field-deliverables-${index}-description`}
                type="text"
                value={item.description || ''}
                maxLength={160}
                onChange={(e) => onUpdate({ ...item, description: e.target.value })}
                placeholder="e.g. High-level narrative for board and executive leadership."
                aria-label={`Deliverable ${index + 1} Description`}
                className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                  fieldErrors[`deliverables.${index}.description`] ? 'border-danger-text' : 'border-border'
                }`}
              />
              <div className="flex justify-end mt-1">
                <span className="text-xs text-slate">{(item.description || '').length}/160</span>
              </div>
              {fieldErrors[`deliverables.${index}.description`] && (
                <p className="text-xs text-danger-text mt-1" role="alert">
                  {fieldErrors[`deliverables.${index}.description`]}
                </p>
              )}
            </div>
          </div>
        )}
      />
    </fieldset>
  );
}
