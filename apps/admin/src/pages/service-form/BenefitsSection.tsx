import React from 'react';
import { RepeatableList } from '../../components/common/index.js';
import { generateClientId, type RepeatableBenefitItem } from '../serviceFormUtils.js';

export interface BenefitsSectionProps {
  intro: string;
  items: RepeatableBenefitItem[];
  errorMessage?: string;
  fieldErrors: Record<string, string>;
  onIntroChange: (intro: string) => void;
  onChange: (items: RepeatableBenefitItem[]) => void;
}

export function BenefitsSection({
  intro,
  items,
  errorMessage,
  fieldErrors,
  onIntroChange,
  onChange,
}: BenefitsSectionProps): React.JSX.Element {
  return (
    <fieldset className="border border-border rounded-lg p-5 bg-white space-y-4">
      <legend className="text-lg font-semibold text-ink px-1">
        <h3>Benefits</h3>
      </legend>

      <div>
        <label
          htmlFor="field-benefits-intro"
          className="block text-sm font-medium text-ink mb-1"
        >
          Benefits Intro
        </label>
        <input
          id="field-benefits-intro"
          type="text"
          value={intro}
          maxLength={140}
          onChange={(e) => onIntroChange(e.target.value)}
          placeholder="e.g. Key capabilities and assurance delivered to your organization."
          className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
            fieldErrors['benefits.intro'] ? 'border-danger-text' : 'border-border'
          }`}
        />
        <div className="flex justify-between items-center mt-1">
          <span className="text-xs text-slate">Optional intro line (max 140 chars)</span>
          <span className="text-xs text-slate">{intro.length}/140</span>
        </div>
        {fieldErrors['benefits.intro'] && (
          <p className="text-xs text-danger-text mt-1" role="alert">
            {fieldErrors['benefits.intro']}
          </p>
        )}
      </div>

      <RepeatableList<RepeatableBenefitItem>
        title=""
        itemLabel="benefit"
        description="Core value propositions (up to 6 items)."
        items={items}
        onItemsChange={onChange}
        createDefaultItem={() => ({ _clientId: generateClientId(), title: '', description: '' })}
        getItemId={(item) => item._clientId}
        maxItems={6}
        errorMessage={errorMessage}
        renderItem={(item, index, onUpdate) => (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor={`field-benefits-${index}-title`}
                className="block text-xs font-medium text-slate mb-1"
              >
                Benefit {index + 1} Title
              </label>
              <input
                id={`field-benefits-${index}-title`}
                type="text"
                value={item.title}
                maxLength={60}
                onChange={(e) => onUpdate({ ...item, title: e.target.value })}
                placeholder="e.g. Proactive Threat Detection"
                aria-label={`Benefit ${index + 1} Title`}
                className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                  fieldErrors[`benefits.items.${index}.title`] ? 'border-danger-text' : 'border-border'
                }`}
              />
              <div className="flex justify-end mt-1">
                <span className="text-xs text-slate">{item.title.length}/60</span>
              </div>
              {fieldErrors[`benefits.items.${index}.title`] && (
                <p className="text-xs text-danger-text mt-1" role="alert">
                  {fieldErrors[`benefits.items.${index}.title`]}
                </p>
              )}
            </div>
            <div className="md:col-span-2">
              <label
                htmlFor={`field-benefits-${index}-description`}
                className="block text-xs font-medium text-slate mb-1"
              >
                Benefit {index + 1} Description
              </label>
              <input
                id={`field-benefits-${index}-description`}
                type="text"
                value={item.description}
                maxLength={200}
                onChange={(e) => onUpdate({ ...item, description: e.target.value })}
                placeholder="e.g. Continuously monitors external adversary infrastructure and indicators."
                aria-label={`Benefit ${index + 1} Description`}
                className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                  fieldErrors[`benefits.items.${index}.description`] ? 'border-danger-text' : 'border-border'
                }`}
              />
              <div className="flex justify-end mt-1">
                <span className="text-xs text-slate">{item.description.length}/200</span>
              </div>
              {fieldErrors[`benefits.items.${index}.description`] && (
                <p className="text-xs text-danger-text mt-1" role="alert">
                  {fieldErrors[`benefits.items.${index}.description`]}
                </p>
              )}
            </div>
          </div>
        )}
      />
    </fieldset>
  );
}

