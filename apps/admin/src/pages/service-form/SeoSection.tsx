import React from 'react';

export interface SeoSectionProps {
  seoTitle: string;
  seoDescription: string;
  fieldErrors: Record<string, string>;
  onFieldChange: (field: 'seoTitle' | 'seoDescription', value: string) => void;
}

export function SeoSection({
  seoTitle,
  seoDescription,
  fieldErrors,
  onFieldChange,
}: SeoSectionProps): React.JSX.Element {
  return (
    <fieldset className="border border-border rounded-lg p-5 bg-white space-y-4">
      <legend className="text-lg font-semibold text-ink px-1">
        <h2>SEO (Optional)</h2>
      </legend>

      <div className="space-y-4">
        <div>
          <label htmlFor="field-seo-title" className="block text-sm font-medium text-ink mb-1">
            Meta Title
          </label>
          <input
            id="field-seo-title"
            type="text"
            value={seoTitle}
            maxLength={60}
            onChange={(e) => onFieldChange('seoTitle', e.target.value)}
            placeholder="Custom browser and search engine title"
            className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
              fieldErrors['seo.title'] ? 'border-danger-text' : 'border-border'
            }`}
          />
          <div className="flex justify-between items-center mt-1">
            <span className="text-xs text-slate">Max 60 characters</span>
            <span className="text-xs text-slate">{seoTitle.length}/60</span>
          </div>
          {fieldErrors['seo.title'] && (
            <p className="text-xs text-danger-text mt-1" role="alert">
              {fieldErrors['seo.title']}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="field-seo-description"
            className="block text-sm font-medium text-ink mb-1"
          >
            Meta Description
          </label>
          <textarea
            id="field-seo-description"
            rows={2}
            value={seoDescription}
            maxLength={160}
            onChange={(e) => onFieldChange('seoDescription', e.target.value)}
            placeholder="Search engine summary snippet"
            className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
              fieldErrors['seo.description'] ? 'border-danger-text' : 'border-border'
            }`}
          />
          <div className="flex justify-between items-center mt-1">
            <span className="text-xs text-slate">Max 160 characters</span>
            <span className="text-xs text-slate">{seoDescription.length}/160</span>
          </div>
          {fieldErrors['seo.description'] && (
            <p className="text-xs text-danger-text mt-1" role="alert">
              {fieldErrors['seo.description']}
            </p>
          )}
        </div>
      </div>
    </fieldset>
  );
}
