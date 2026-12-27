import React from 'react';
import { Button } from '../../components/common/Button.js';
import { Alert } from '../../components/common/Alert.js';

export interface SiteNotificationsFormData {
  leadRecipients: string[];
}

export interface SiteNotificationsFormProps {
  data: SiteNotificationsFormData;
  onChange: (updated: SiteNotificationsFormData) => void;
  fieldErrors: Record<string, string>;
}

export function sanitizeNotificationsSetting(
  form: SiteNotificationsFormData,
): { leadRecipients: string[] } {
  const recipients = (form.leadRecipients || [])
    .map((e) => (typeof e === 'string' ? e.trim() : ''))
    .filter((e) => e.length > 0);

  return {
    leadRecipients: recipients.length > 0 ? recipients : [''],
  };
}

export function SiteNotificationsForm({
  data,
  onChange,
  fieldErrors,
}: SiteNotificationsFormProps): React.JSX.Element {
  const recipients = data.leadRecipients && data.leadRecipients.length > 0
    ? data.leadRecipients
    : [''];

  const handleUpdate = (index: number, val: string) => {
    const updated = [...recipients];
    updated[index] = val;
    onChange({ leadRecipients: updated });
  };

  const handleAdd = () => {
    if (recipients.length >= 5) return;
    onChange({ leadRecipients: [...recipients, ''] });
  };

  const handleRemove = (index: number) => {
    if (recipients.length <= 1) return;
    const updated = recipients.filter((_, i) => i !== index);
    onChange({ leadRecipients: updated });
  };

  return (
    <div className="space-y-6">
      {/* SEC-020 Security Note: Admin Only */}
      <Alert variant="warn">
        <strong className="block font-semibold">Security Notice (Internal Only)</strong>
        <p className="text-xs mt-0.5">
          Visible to administrators only. Never shown on the public site. These addresses receive inbound inquiries and contact form submissions.
        </p>
      </Alert>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium font-sans text-ink">
            Inbound Lead Notification Recipients{' '}
            <span className="text-xs text-slate font-normal">(1 to 5 emails required)</span>
          </label>
          <span className="text-xs font-mono text-slate">
            {recipients.length} / 5
          </span>
        </div>

        {recipients.map((email, idx) => {
          const error = fieldErrors[`leadRecipients.${idx}`] || fieldErrors.leadRecipients;
          const inputId = `field-leadRecipients-${idx}`;

          return (
            <div key={idx} className="flex flex-col gap-1.5 p-3.5 bg-cream/40 rounded-[var(--radius-card)] border border-border">
              <div className="flex items-center justify-between">
                <label
                  htmlFor={inputId}
                  className="text-xs font-semibold text-slate uppercase tracking-wide"
                >
                  Lead recipient email #{idx + 1}
                </label>
                {recipients.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    aria-label={`Remove recipient #${idx + 1}`}
                    className="text-xs text-danger-text hover:underline min-h-[44px] min-w-[44px] inline-flex items-center justify-center cursor-pointer"
                  >
                    Remove
                  </button>
                ) : null}
              </div>

              <input
                id={inputId}
                type="email"
                required
                value={email}
                onChange={(e) => handleUpdate(idx, e.target.value)}
                aria-invalid={error ? 'true' : undefined}
                aria-describedby={error ? `${inputId}-error` : undefined}
                placeholder="admin@company.com"
                className={`w-full min-h-[44px] px-3.5 py-2 text-sm font-sans bg-white text-ink border rounded-[var(--radius-btn)] transition-colors focus-visible:outline-2 focus-visible:outline-blue focus-visible:outline-offset-2 ${
                  error
                    ? 'border-danger-text focus-visible:outline-danger-text'
                    : 'border-border hover:border-slate/50'
                }`}
              />

              {error ? (
                <p id={`${inputId}-error`} role="alert" className="text-xs text-danger-text font-medium">
                  {error}
                </p>
              ) : null}
            </div>
          );
        })}

        <div className="pt-2">
          <Button
            variant="secondary"
            type="button"
            onClick={handleAdd}
            disabled={recipients.length >= 5}
            className="w-full sm:w-auto"
          >
            + Add recipient
          </Button>
        </div>
      </div>
    </div>
  );
}
