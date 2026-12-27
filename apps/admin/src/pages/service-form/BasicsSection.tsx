import React from 'react';
import {
  IconKeys,
  Categories,
  type Category,
  type IconKey,
} from '@site/shared';
import type { ServiceGroup } from '../../api/client.js';
import type { ServiceFormData } from '../serviceFormUtils.js';

export interface BasicsSectionProps {
  formData: Pick<ServiceFormData, 'title' | 'slug' | 'category' | 'group' | 'iconKey' | 'summary'>;
  mode: 'create' | 'edit';
  isSlugLocked: boolean;
  filteredGroups: ServiceGroup[];
  fieldErrors: Record<string, string>;
  onTitleChange: (value: string) => void;
  onSlugChange: (value: string) => void;
  onCategoryChange: (category: Category) => void;
  onFieldChange: <K extends keyof ServiceFormData>(field: K, value: ServiceFormData[K]) => void;
}

export function BasicsSection({
  formData,
  mode,
  isSlugLocked,
  filteredGroups,
  fieldErrors,
  onTitleChange,
  onSlugChange,
  onCategoryChange,
  onFieldChange,
}: BasicsSectionProps): React.JSX.Element {
  return (
    <fieldset className="border border-border rounded-lg p-5 bg-white space-y-4">
      <legend className="text-lg font-semibold text-ink px-1">
        <h2>Basics</h2>
      </legend>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Title */}
        <div>
          <label htmlFor="field-title" className="block text-sm font-medium text-ink mb-1">
            Title <span className="text-danger-text">(required)</span>
          </label>
          <input
            id="field-title"
            type="text"
            value={formData.title}
            onChange={(e) => onTitleChange(e.target.value)}
            maxLength={90}
            aria-describedby={fieldErrors['title'] ? 'field-title-error' : 'field-title-hint'}
            className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
              fieldErrors['title'] ? 'border-danger-text' : 'border-border'
            }`}
          />
          <div className="flex justify-between items-center mt-1">
            <span id="field-title-hint" className="text-xs text-slate">
              3–90 characters
            </span>
            <span className="text-xs text-slate">{formData.title.length}/90</span>
          </div>
          {fieldErrors['title'] && (
            <p id="field-title-error" className="text-xs text-danger-text mt-1" role="alert">
              {fieldErrors['title']}
            </p>
          )}
        </div>

        {/* Slug */}
        <div>
          <label htmlFor="field-slug" className="block text-sm font-medium text-ink mb-1">
            Slug <span className="text-danger-text">(required)</span>
          </label>
          <input
            id="field-slug"
            type="text"
            value={formData.slug}
            readOnly={isSlugLocked}
            disabled={isSlugLocked}
            onChange={(e) => onSlugChange(e.target.value)}
            aria-describedby={
              fieldErrors['slug']
                ? 'field-slug-error'
                : isSlugLocked
                ? 'field-slug-locked-hint'
                : 'field-slug-hint'
            }
            className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
              isSlugLocked ? 'opacity-60 cursor-not-allowed bg-cream' : ''
            } ${fieldErrors['slug'] ? 'border-danger-text' : 'border-border'}`}
          />
          <div className="mt-1">
            {isSlugLocked ? (
              <span id="field-slug-locked-hint" className="text-xs text-warn-text">
                Slug cannot be changed once service has been published
              </span>
            ) : (
              <span id="field-slug-hint" className="text-xs text-slate">
                lowercase-kebab-case (e.g. penetration-testing)
              </span>
            )}
          </div>
          {fieldErrors['slug'] && (
            <p id="field-slug-error" className="text-xs text-danger-text mt-1" role="alert">
              {fieldErrors['slug']}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Category */}
        <div>
          <label htmlFor="field-category" className="block text-sm font-medium text-ink mb-1">
            Category <span className="text-danger-text">(required)</span>
          </label>
          <select
            id="field-category"
            value={formData.category}
            disabled={mode === 'edit'}
            onChange={(e) => onCategoryChange(e.target.value as Category)}
            className={`w-full bg-white border rounded-md px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
              mode === 'edit' ? 'opacity-60 cursor-not-allowed bg-cream' : ''
            } ${fieldErrors['category'] ? 'border-danger-text' : 'border-border'}`}
          >
            {Categories.map((c) => (
              <option key={c} value={c}>
                {c.toUpperCase()}
              </option>
            ))}
          </select>
          {mode === 'edit' && (
            <span className="text-xs text-slate mt-1 block">
              Category is permanent and immutable
            </span>
          )}
        </div>

        {/* Service Group */}
        <div>
          <label htmlFor="field-group" className="block text-sm font-medium text-ink mb-1">
            Group <span className="text-danger-text">(required)</span>
          </label>
          <select
            id="field-group"
            value={formData.group}
            onChange={(e) => onFieldChange('group', e.target.value)}
            aria-describedby={fieldErrors['group'] ? 'field-group-error' : undefined}
            className={`w-full bg-white border rounded-md px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
              fieldErrors['group'] ? 'border-danger-text' : 'border-border'
            }`}
          >
            <option value="">-- Select group --</option>
            {filteredGroups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          {fieldErrors['group'] && (
            <p id="field-group-error" className="text-xs text-danger-text mt-1" role="alert">
              {fieldErrors['group']}
            </p>
          )}
        </div>

        {/* IconKey */}
        <div>
          <label htmlFor="field-iconKey" className="block text-sm font-medium text-ink mb-1">
            Icon <span className="text-danger-text">(required)</span>
          </label>
          <select
            id="field-iconKey"
            value={formData.iconKey}
            onChange={(e) => onFieldChange('iconKey', e.target.value as IconKey)}
            className="w-full bg-white border border-border rounded-md px-3 py-2 text-ink focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px]"
          >
            {IconKeys.map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary */}
      <div>
        <label htmlFor="field-summary" className="block text-sm font-medium text-ink mb-1">
          Summary <span className="text-danger-text">(required)</span>
        </label>
        <textarea
          id="field-summary"
          rows={2}
          value={formData.summary}
          onChange={(e) => onFieldChange('summary', e.target.value)}
          maxLength={160}
          aria-describedby={fieldErrors['summary'] ? 'field-summary-error' : 'field-summary-hint'}
          className={`w-full bg-white border rounded-md px-3 py-2 text-ink placeholder-slate focus:outline-none focus:ring-2 focus:ring-blue min-h-[44px] ${
            fieldErrors['summary'] ? 'border-danger-text' : 'border-border'
          }`}
        />
        <div className="flex justify-between items-center mt-1">
          <span id="field-summary-hint" className="text-xs text-slate">
            20–160 characters (shown on cards and page header)
          </span>
          <span className="text-xs text-slate">{formData.summary.length}/160</span>
        </div>
        {fieldErrors['summary'] && (
          <p id="field-summary-error" className="text-xs text-danger-text mt-1" role="alert">
            {fieldErrors['summary']}
          </p>
        )}
      </div>
    </fieldset>
  );
}
