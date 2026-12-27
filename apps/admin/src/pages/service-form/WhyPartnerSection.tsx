import React from 'react';
import { RepeatableList } from '../../components/common/index.js';
import { generateClientId, type RepeatableWhyPartnerReason } from '../serviceFormUtils.js';

export interface WhyPartnerSectionProps {
  intro: string;
  reasons: RepeatableWhyPartnerReason[];
  errorMessage?: string;
  fieldErrors: Record<string, string>;
  onIntroChange: (intro: string) => void;
  onChange: (reasons: RepeatableWhyPartnerReason[]) => void;
}

export function WhyPartnerSection({
  intro,
  reasons,
  errorMessage,
  fieldErrors,
  onIntroChange,
  onChange,
}: WhyPartnerSectionProps): React.JSX.Element {
  return (
    <fieldset className="border border-border rounded-lg p-5 bg-white space-y-4">
      <legend className="text-lg font-semibold text-ink px-1">
        <h3>Why Partner</h3>
      </legend>

      <div>
        <label
          htmlFor="field-why-partner-intro"
          className="block text-sm font-medium text-ink mb-1"
        >
          Why Partner Intro
        </label>
        <textarea
          id="field-why-partner-intro"
          rows={3}
          value={intro}
          maxLength={300}
          onChange={(e) => onIntroChange(e.target.value)}
          placeholder="e.g. We combine specialized operational tradecraft with human-in-the-loop validation."
          className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue ${
            fieldErrors['whyPartner.intro'] ? 'border-danger-text' : 'border-border'
          }`}
        />
        <div className="flex justify-between items-center mt-1">
          <span className="text-xs text-slate">Optional intro paragraph (max 300 chars)</span>
          <span className="text-xs text-slate">{intro.length}/300</span>
        </div>
        {fieldErrors['whyPartner.intro'] && (
          <p className="text-xs text-danger-text mt-1" role="alert">
            {fieldErrors['whyPartner.intro']}
          </p>
        )}
      </div>

      <RepeatableList<RepeatableWhyPartnerReason>
        title=""
        itemLabel="reason"
        description="Key partnership reasons (up to 6 items)."
        items={reasons}
        onItemsChange={onChange}
        createDefaultItem={() => ({ _clientId: generateClientId(), title: '', supportingLine: '' })}
        getItemId={(item) => item._clientId}
        maxItems={6}
        errorMessage={errorMessage}
        renderItem={(item, index, onUpdate) => (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor={`field-why-partner-${index}-title`}
                className="block text-xs font-medium text-slate mb-1"
              >
                Reason {index + 1} Title
              </label>
              <input
                id={`field-why-partner-${index}-title`}
                type="text"
                value={item.title}
                maxLength={60}
                onChange={(e) => onUpdate({ ...item, title: e.target.value })}
                placeholder="e.g. Certified Practitioners"
                aria-label={`Reason ${index + 1} Title`}
                className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                  fieldErrors[`whyPartner.reasons.${index}.title`] ? 'border-danger-text' : 'border-border'
                }`}
              />
              <div className="flex justify-end mt-1">
                <span className="text-xs text-slate">{item.title.length}/60</span>
              </div>
              {fieldErrors[`whyPartner.reasons.${index}.title`] && (
                <p className="text-xs text-danger-text mt-1" role="alert">
                  {fieldErrors[`whyPartner.reasons.${index}.title`]}
                </p>
              )}
            </div>
            <div className="md:col-span-2">
              <label
                htmlFor={`field-why-partner-${index}-supportingLine`}
                className="block text-xs font-medium text-slate mb-1"
              >
                Reason {index + 1} Supporting Line
              </label>
              <input
                id={`field-why-partner-${index}-supportingLine`}
                type="text"
                value={item.supportingLine}
                maxLength={140}
                onChange={(e) => onUpdate({ ...item, supportingLine: e.target.value })}
                placeholder="e.g. Our engineers hold active OSCP, OSCE, and CREST credentials."
                aria-label={`Reason ${index + 1} Supporting Line`}
                className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
                  fieldErrors[`whyPartner.reasons.${index}.supportingLine`] ? 'border-danger-text' : 'border-border'
                }`}
              />
              <div className="flex justify-end mt-1">
                <span className="text-xs text-slate">{item.supportingLine.length}/140</span>
              </div>
              {fieldErrors[`whyPartner.reasons.${index}.supportingLine`] && (
                <p className="text-xs text-danger-text mt-1" role="alert">
                  {fieldErrors[`whyPartner.reasons.${index}.supportingLine`]}
                </p>
              )}
            </div>
          </div>
        )}
      />
    </fieldset>
  );
}

