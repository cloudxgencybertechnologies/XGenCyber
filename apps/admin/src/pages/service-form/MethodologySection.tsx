import React from 'react';
import { RepeatableList } from '../../components/common/index.js';
import { generateClientId, type RepeatableMethodologyStep } from '../serviceFormUtils.js';

export interface MethodologySectionProps {
  items: RepeatableMethodologyStep[];
  errorMessage?: string;
  fieldErrors: Record<string, string>;
  onChange: (items: RepeatableMethodologyStep[]) => void;
}

export function MethodologySection({
  items,
  errorMessage,
  fieldErrors,
  onChange,
}: MethodologySectionProps): React.JSX.Element {
  return (
    <fieldset className="border border-border rounded-lg p-5 bg-white space-y-4">
      <legend className="text-lg font-semibold text-ink px-1">
        <h3>Methodology</h3>
      </legend>

      <RepeatableList<RepeatableMethodologyStep>
        title=""
        itemLabel="methodology step"
        description="Structured delivery stages (01..0N, up to 6 steps)."
        items={items}
        onItemsChange={onChange}
        createDefaultItem={() => ({ _clientId: generateClientId(), name: '', description: '' })}
        getItemId={(item) => item._clientId}
        maxItems={6}
        errorMessage={errorMessage}
        renderItem={(item, index, onUpdate) => (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor={`field-methodology-${index}-name`}
                className="block text-xs font-medium text-slate mb-1"
              >
                Step {index + 1} Name
              </label>
              <input
                id={`field-methodology-${index}-name`}
                type="text"
                value={item.name}
                maxLength={50}
                onChange={(e) => onUpdate({ ...item, name: e.target.value })}
                placeholder="e.g. Scoping & Threat Modeling"
                aria-label={`Step ${index + 1} Name`}
                className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                  fieldErrors[`methodology.${index}.name`] ? 'border-danger-text' : 'border-border'
                }`}
              />
              <div className="flex justify-end mt-1">
                <span className="text-xs text-slate">{item.name.length}/50</span>
              </div>
              {fieldErrors[`methodology.${index}.name`] && (
                <p className="text-xs text-danger-text mt-1" role="alert">
                  {fieldErrors[`methodology.${index}.name`]}
                </p>
              )}
            </div>
            <div className="md:col-span-2">
              <label
                htmlFor={`field-methodology-${index}-description`}
                className="block text-xs font-medium text-slate mb-1"
              >
                Step {index + 1} Description
              </label>
              <input
                id={`field-methodology-${index}-description`}
                type="text"
                value={item.description}
                maxLength={200}
                onChange={(e) => onUpdate({ ...item, description: e.target.value })}
                placeholder="e.g. Enumerate key assets and define engagement rules of engagement."
                aria-label={`Step ${index + 1} Description`}
                className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                  fieldErrors[`methodology.${index}.description`] ? 'border-danger-text' : 'border-border'
                }`}
              />
              <div className="flex justify-end mt-1">
                <span className="text-xs text-slate">{item.description.length}/200</span>
              </div>
              {fieldErrors[`methodology.${index}.description`] && (
                <p className="text-xs text-danger-text mt-1" role="alert">
                  {fieldErrors[`methodology.${index}.description`]}
                </p>
              )}
            </div>
          </div>
        )}
      />
    </fieldset>
  );
}

