import React from 'react';
import { TextField } from '../../components/common/TextField.js';
import { Textarea } from '../../components/common/Textarea.js';

export interface HomeHeroFormData {
  label: string;
  headlineParts: {
    regular: string;
    italicAccent: string;
    suffix?: string;
  };
  subtext: string;
  primaryCta: {
    label: string;
    href: string;
  };
  secondaryCta: {
    label: string;
    href: string;
  };
  note: string;
}

export interface HomeHeroFormProps {
  data: HomeHeroFormData;
  onChange: (updated: HomeHeroFormData) => void;
  fieldErrors: Record<string, string>;
}

export function sanitizeHeroSetting(form: HomeHeroFormData): Record<string, unknown> {
  const headlineParts: Record<string, unknown> = {
    regular: form.headlineParts?.regular ? form.headlineParts.regular.trim() : '',
    italicAccent: form.headlineParts?.italicAccent ? form.headlineParts.italicAccent.trim() : '',
  };
  if (form.headlineParts?.suffix && form.headlineParts.suffix.trim().length > 0) {
    headlineParts.suffix = form.headlineParts.suffix.trim();
  }

  return {
    label: form.label ? form.label.trim() : '',
    headlineParts,
    subtext: form.subtext ? form.subtext.trim() : '',
    primaryCta: {
      label: form.primaryCta?.label ? form.primaryCta.label.trim() : '',
      href: form.primaryCta?.href ? form.primaryCta.href.trim() : '',
    },
    secondaryCta: {
      label: form.secondaryCta?.label ? form.secondaryCta.label.trim() : '',
      href: form.secondaryCta?.href ? form.secondaryCta.href.trim() : '',
    },
    note: form.note ? form.note.trim() : '',
  };
}

export function HomeHeroForm({
  data,
  onChange,
  fieldErrors,
}: HomeHeroFormProps): React.JSX.Element {
  const parts = data.headlineParts || { regular: '', italicAccent: '', suffix: '' };
  const primaryCta = data.primaryCta || { label: '', href: '' };
  const secondaryCta = data.secondaryCta || { label: '', href: '' };

  const updateParts = (key: 'regular' | 'italicAccent' | 'suffix', val: string) => {
    onChange({
      ...data,
      headlineParts: {
        ...parts,
        [key]: val,
      },
    });
  };

  const updatePrimary = (key: 'label' | 'href', val: string) => {
    onChange({
      ...data,
      primaryCta: {
        ...primaryCta,
        [key]: val,
      },
    });
  };

  const updateSecondary = (key: 'label' | 'href', val: string) => {
    onChange({
      ...data,
      secondaryCta: {
        ...secondaryCta,
        [key]: val,
      },
    });
  };

  return (
    <div className="space-y-6">
      <TextField
        id="field-label"
        label="Category Badge Label"
        required
        maxLength={60}
        value={data.label || ''}
        onChange={(e) => onChange({ ...data, label: e.target.value })}
        error={fieldErrors.label}
        helperText="Small eyebrow badge text above main headline (max 60 characters)."
      />

      {/* Live Plain-Text Preview of Headline */}
      <div className="p-4 bg-cream/70 rounded-[var(--radius-card)] border border-border">
        <span className="text-xs font-semibold text-slate uppercase tracking-wide block mb-1">
          Live Headline Preview
        </span>
        <p data-testid="headline-preview" className="text-xl font-bold text-ink font-sans tracking-tight">
          {parts.regular ? `${parts.regular} ` : ''}
          <em>{parts.italicAccent || ''}</em>
          {parts.suffix ? ` ${parts.suffix}` : ''}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <TextField
          id="field-headlineParts-regular"
          label="Regular Headline"
          required
          maxLength={80}
          value={parts.regular || ''}
          onChange={(e) => updateParts('regular', e.target.value)}
          error={fieldErrors['headlineParts.regular']}
          helperText="Standard weight prefix (max 80 chars)."
        />

        <TextField
          id="field-headlineParts-italicAccent"
          label="Italic Accent Headline"
          required
          maxLength={60}
          value={parts.italicAccent || ''}
          onChange={(e) => updateParts('italicAccent', e.target.value)}
          error={fieldErrors['headlineParts.italicAccent']}
          helperText="Emphasis accent part (max 60 chars)."
        />

        <TextField
          id="field-headlineParts-suffix"
          label="Headline Suffix"
          maxLength={80}
          value={parts.suffix || ''}
          onChange={(e) => updateParts('suffix', e.target.value)}
          error={fieldErrors['headlineParts.suffix']}
          helperText="Optional ending phrase (max 80 chars)."
        />
      </div>

      <Textarea
        id="field-subtext"
        label="Hero Subtext"
        required
        rows={3}
        maxLength={300}
        showCount
        value={data.subtext || ''}
        onChange={(e) => onChange({ ...data, subtext: e.target.value })}
        error={fieldErrors.subtext}
        helperText="Compelling value proposition paragraph (10 to 300 characters)."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 p-4 bg-cream/30 rounded-[var(--radius-card)] border border-border">
        <div className="space-y-4">
          <span className="text-xs font-semibold text-slate uppercase tracking-wide block">
            Primary Call to Action
          </span>
          <TextField
            id="field-primaryCta-label"
            label="Primary CTA Label"
            required
            maxLength={40}
            value={primaryCta.label || ''}
            onChange={(e) => updatePrimary('label', e.target.value)}
            error={fieldErrors['primaryCta.label']}
          />
          <TextField
            id="field-primaryCta-href"
            label="Primary CTA URL"
            required
            maxLength={200}
            value={primaryCta.href || ''}
            onChange={(e) => updatePrimary('href', e.target.value)}
            error={fieldErrors['primaryCta.href']}
            helperText="e.g. /services or /contact"
          />
        </div>

        <div className="space-y-4">
          <span className="text-xs font-semibold text-slate uppercase tracking-wide block">
            Secondary Call to Action
          </span>
          <TextField
            id="field-secondaryCta-label"
            label="Secondary CTA Label"
            required
            maxLength={40}
            value={secondaryCta.label || ''}
            onChange={(e) => updateSecondary('label', e.target.value)}
            error={fieldErrors['secondaryCta.label']}
          />
          <TextField
            id="field-secondaryCta-href"
            label="Secondary CTA URL"
            required
            maxLength={200}
            value={secondaryCta.href || ''}
            onChange={(e) => updateSecondary('href', e.target.value)}
            error={fieldErrors['secondaryCta.href']}
            helperText="e.g. /company or /case-studies"
          />
        </div>
      </div>

      <TextField
        id="field-note"
        label="Banner Note"
        required
        maxLength={120}
        value={data.note || ''}
        onChange={(e) => onChange({ ...data, note: e.target.value })}
        error={fieldErrors.note}
        helperText="Social proof statement or guarantee under CTAs (max 120 characters)."
      />
    </div>
  );
}
