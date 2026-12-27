import React from 'react';
import { TextField } from '../../components/common/TextField.js';

export interface SiteSocialFormData {
  linkedin?: string;
  github?: string;
  x?: string;
}

export interface SiteSocialFormProps {
  data: SiteSocialFormData;
  onChange: (updated: SiteSocialFormData) => void;
  fieldErrors: Record<string, string>;
}

export function sanitizeSocialSetting(form: SiteSocialFormData): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (form.linkedin && form.linkedin.trim().length > 0) {
    payload.linkedin = form.linkedin.trim();
  }
  if (form.github && form.github.trim().length > 0) {
    payload.github = form.github.trim();
  }
  if (form.x && form.x.trim().length > 0) {
    payload.x = form.x.trim();
  }
  return payload;
}

export function SiteSocialForm({
  data,
  onChange,
  fieldErrors,
}: SiteSocialFormProps): React.JSX.Element {
  return (
    <div className="space-y-6">
      <TextField
        id="field-linkedin"
        label="LinkedIn URL"
        type="url"
        maxLength={200}
        value={data.linkedin || ''}
        onChange={(e) => onChange({ ...data, linkedin: e.target.value })}
        error={fieldErrors.linkedin}
        helperText="Official company LinkedIn page URL (e.g., https://linkedin.com/company/example)."
      />

      <TextField
        id="field-github"
        label="GitHub URL"
        type="url"
        maxLength={200}
        value={data.github || ''}
        onChange={(e) => onChange({ ...data, github: e.target.value })}
        error={fieldErrors.github}
        helperText="Official company GitHub organization URL (e.g., https://github.com/example)."
      />

      <TextField
        id="field-x"
        label="X (Twitter) URL"
        type="url"
        maxLength={200}
        value={data.x || ''}
        onChange={(e) => onChange({ ...data, x: e.target.value })}
        error={fieldErrors.x}
        helperText="Official company X / Twitter profile URL (e.g., https://x.com/example)."
      />
    </div>
  );
}
