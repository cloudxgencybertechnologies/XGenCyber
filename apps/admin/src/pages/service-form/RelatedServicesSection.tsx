import React from 'react';
import type { AdminServiceListItem } from '../../api/client.js';

export interface RelatedServicesSectionProps {
  otherServices: AdminServiceListItem[];
  selectedIds: string[];
  errorMessage?: string;
  onChange: (ids: string[]) => void;
}

export function RelatedServicesSection({
  otherServices,
  selectedIds,
  errorMessage,
  onChange,
}: RelatedServicesSectionProps): React.JSX.Element {
  return (
    <fieldset className="border border-border rounded-lg p-5 bg-white space-y-3">
      <legend className="text-lg font-semibold text-ink px-1">
        <h2>Related Services</h2>
      </legend>
      <p className="text-sm text-slate">
        Select up to 3 complementary services (never references itself). Currently selected:{' '}
        {selectedIds.length}/3
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-2">
        {otherServices.map((service) => {
          const isChecked = selectedIds.includes(service.id);
          const isMaxReached = !isChecked && selectedIds.length >= 3;

          return (
            <label
              key={service.id}
              htmlFor={`related-service-${service.id}`}
              className={`flex items-start gap-3 p-3 rounded-md border min-h-[44px] cursor-pointer transition-colors ${
                isChecked
                  ? 'bg-soft-blue border-blue text-ink'
                  : isMaxReached
                  ? 'opacity-40 cursor-not-allowed border-border bg-cream'
                  : 'border-border bg-white hover:bg-cream text-ink'
              }`}
            >
              <input
                type="checkbox"
                id={`related-service-${service.id}`}
                checked={isChecked}
                disabled={isMaxReached}
                onChange={(e) => {
                  if (e.target.checked) {
                    if (selectedIds.length < 3) {
                      onChange([...selectedIds, service.id]);
                    }
                  } else {
                    onChange(selectedIds.filter((sId) => sId !== service.id));
                  }
                }}
                className="mt-1 h-4 w-4 rounded border-border text-blue focus:ring-blue"
              />
              <span className="text-sm font-medium">
                {service.title} <span className="text-xs text-slate capitalize">({service.category})</span>
              </span>
            </label>
          );
        })}
      </div>
      {errorMessage && (
        <p className="text-xs text-danger-text mt-1" role="alert">
          {errorMessage}
        </p>
      )}
    </fieldset>
  );
}
