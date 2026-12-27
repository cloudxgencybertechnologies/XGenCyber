import React from 'react';
import { TextField } from '../../components/common/TextField.js';
import { Textarea } from '../../components/common/Textarea.js';

export interface SiteContactFormData {
  email: string;
  phone?: string;
  address?: string;
  hours?: string;
  responseTime?: string;
}

export interface SiteContactFormProps {
  data: SiteContactFormData;
  onChange: (updated: SiteContactFormData) => void;
  fieldErrors: Record<string, string>;
}

export function sanitizeContactSetting(form: SiteContactFormData): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    email: form.email ? form.email.trim() : '',
  };
  if (form.phone && form.phone.trim().length > 0) {
    payload.phone = form.phone.trim();
  }
  if (form.address && form.address.trim().length > 0) {
    payload.address = form.address.trim();
  }
  if (form.hours && form.hours.trim().length > 0) {
    payload.hours = form.hours.trim();
  }
  if (form.responseTime && form.responseTime.trim().length > 0) {
    payload.responseTime = form.responseTime.trim();
  }
  return payload;
}

export function SiteContactForm({
  data,
  onChange,
  fieldErrors,
}: SiteContactFormProps): React.JSX.Element {
  return (
    <div className="space-y-6">
      <TextField
        id="field-email"
        label="Email"
        type="email"
        required
        value={data.email || ''}
        onChange={(e) => onChange({ ...data, email: e.target.value })}
        error={fieldErrors.email}
        helperText="Primary contact and inquiry email address."
      />

      <TextField
        id="field-phone"
        label="Phone"
        type="tel"
        maxLength={30}
        value={data.phone || ''}
        onChange={(e) => onChange({ ...data, phone: e.target.value })}
        error={fieldErrors.phone}
        helperText="Direct phone line (optional, max 30 characters)."
      />

      <Textarea
        id="field-address"
        label="Office Address"
        rows={3}
        value={data.address || ''}
        onChange={(e) => onChange({ ...data, address: e.target.value })}
        error={fieldErrors.address}
        helperText="Physical headquarters or postal address (optional, max 200 characters)."
        maxLength={200}
        showCount
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        <TextField
          id="field-hours"
          label="Business Hours"
          maxLength={100}
          value={data.hours || ''}
          onChange={(e) => onChange({ ...data, hours: e.target.value })}
          error={fieldErrors.hours}
          helperText="e.g. Mon-Fri 9:00 AM - 6:00 PM EST (optional, max 100 characters)."
        />

        <TextField
          id="field-responseTime"
          label="SLA Response Time"
          maxLength={100}
          value={data.responseTime || ''}
          onChange={(e) => onChange({ ...data, responseTime: e.target.value })}
          error={fieldErrors.responseTime}
          helperText="e.g. Within 2 business hours (optional, max 100 characters)."
        />
      </div>
    </div>
  );
}
