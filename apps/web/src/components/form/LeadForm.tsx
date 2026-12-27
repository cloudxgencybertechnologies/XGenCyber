'use client';

import React, { useState, useRef } from 'react';
import Link from '../AppLink';
import { TextField } from './TextField';
import { TextArea } from './TextArea';
import { Select, type SelectOption } from './Select';
import { Checkbox } from './Checkbox';
import { FormMessage } from './FormMessage';
import { TurnstileWidget } from './TurnstileWidget';
import { Button } from '../ui/Button';
import {
  validateLeadForm,
  mapApiResponse,
  type ClientLeadFormValues,
  type ApiErrorPayload,
} from '../../lib/leadForm';

export interface LeadFormProps {
  apiOrigin: string;
  siteKey?: string;
  contactEmail?: string;
  preselectedServiceSlug?: string;
  services?: Array<{ slug: string; title: string }>;
  lockedService?: { slug: string; title: string };
  defaultInterestCategory?: 'security' | 'ai';
  prefilledMessage?: string;
}

const INTEREST_OPTIONS: SelectOption[] = [
  { value: 'security', label: 'Cybersecurity' },
  { value: 'ai', label: 'AI Solutions' },
  { value: 'both', label: 'Both Cybersecurity & AI' },
  { value: 'unsure', label: 'Not sure yet' },
];

export function LeadForm({
  apiOrigin,
  siteKey,
  contactEmail,
  preselectedServiceSlug = '',
  services = [],
  lockedService,
  defaultInterestCategory,
  prefilledMessage = '',
}: LeadFormProps) {
  const isProd = process.env.NODE_ENV === 'production';
  const cleanEmail =
    contactEmail && !contactEmail.includes('[') ? contactEmail.trim() : undefined;

  // Form field state
  const [values, setValues] = useState<ClientLeadFormValues>({
    name: '',
    email: '',
    company: '',
    phone: '',
    interestCategory: defaultInterestCategory || '',
    serviceSlug: lockedService?.slug || preselectedServiceSlug || '',
    message: prefilledMessage || '',
    consent: false,
    honeypot: '',
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [resetTrigger, setResetTrigger] = useState<number>(0);

  const formRef = useRef<HTMLFormElement>(null);

  // Missing site key in production (D5)
  if (isProd && !siteKey) {
    return (
      <div className="p-6 bg-white rounded-card border border-border shadow-xs">
        <FormMessage type="error">
          The enquiry form is temporarily unavailable.
          {cleanEmail && ` Please reach out directly to ${cleanEmail}.`}
        </FormMessage>
      </div>
    );
  }

  const handleChange = (
    field: keyof ClientLeadFormValues,
    value: string | boolean
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBanner(null);

    // Submitting without a token sends NO request (D11)
    if (!turnstileToken) {
      setBanner({
        type: 'error',
        message: 'Please complete the security check before submitting.',
      });
      return;
    }

    // Client-side validation
    const errors = validateLeadForm(values);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const firstField = Object.keys(errors)[0];
      if (firstField) {
        document.getElementById(`lead-${firstField}`)?.focus();
      }
      return;
    }

    setIsSubmitting(true);
    const tokenToSend = turnstileToken;
    // Clear token immediately so it cannot be reused (single-use per D11)
    setTurnstileToken(null);

    const payload: Record<string, unknown> = {
      name: values.name.trim(),
      email: values.email.trim(),
      interestCategory: values.interestCategory,
      message: values.message.trim(),
      consent: values.consent,
      turnstileToken: tokenToSend,
      website: values.honeypot || '',
    };

    if (values.company?.trim()) payload['company'] = values.company.trim();
    if (values.phone?.trim()) payload['phone'] = values.phone.trim();
    const serviceSlugToSend = lockedService ? lockedService.slug : values.serviceSlug;
    if (serviceSlugToSend?.trim()) payload['serviceSlug'] = serviceSlugToSend.trim();

    try {
      const response = await fetch(`${apiOrigin}/api/v1/public/leads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      let json: ApiErrorPayload | null = null;
      try {
        json = (await response.json()) as ApiErrorPayload;
      } catch {
        // non-JSON response handled below
      }

      const mapping = mapApiResponse(
        response.status,
        json,
        response.headers,
        cleanEmail
      );

      if (mapping.isSuccess) {
        // Clear all fields and storage (never write to localStorage or sessionStorage)
        setValues({
          name: '',
          email: '',
          company: '',
          phone: '',
          interestCategory: defaultInterestCategory || '',
          serviceSlug: lockedService?.slug || preselectedServiceSlug || '',
          message: '',
          consent: false,
          honeypot: '',
        });
        setFieldErrors({});
        setBanner({
          type: 'success',
          message:
            mapping.bannerMessage ||
            'Thank you for reaching out. We have received your message and will review it shortly.',
        });
        if (mapping.shouldResetWidget) {
          setResetTrigger((c) => c + 1);
        }
      } else {
        if (mapping.fieldErrors) {
          setFieldErrors(mapping.fieldErrors);
        }
        if (mapping.bannerMessage) {
          setBanner({
            type: 'error',
            message: mapping.bannerMessage,
          });
        }
        if (mapping.focusField) {
          document.getElementById(`lead-${mapping.focusField}`)?.focus();
        }
        if (mapping.shouldResetWidget) {
          setResetTrigger((c) => c + 1);
        } else if (response.status === 429) {
          // Restore token so user can retry submission without doing CAPTCHA again (D9)
          setTurnstileToken(tokenToSend);
        }
      }
    } catch {
      // Network, CORS, or connection error
      const mapping = mapApiResponse(0, null, undefined, cleanEmail);
      setBanner({
        type: 'error',
        message: mapping.bannerMessage || 'An unexpected error occurred. Please try again shortly.',
      });
      if (mapping.shouldResetWidget) {
        setResetTrigger((c) => c + 1);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const serviceOptions: SelectOption[] = services.map((s) => ({
    value: s.slug,
    label: s.title,
  }));

  return (
    <div className="w-full max-w-2xl mx-auto p-6 md:p-8 bg-white rounded-card border border-border shadow-xs">
      <form
        ref={formRef}
        method="post"
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5"
        aria-label="Contact and Consultation Request Form"
      >
        {banner && (
          <FormMessage type={banner.type}>
            {banner.message}
          </FormMessage>
        )}

        {/* Row 1: Name and Email */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TextField
            id="lead-name"
            name="name"
            label="Full Name"
            required
            value={values.name}
            onChange={(e) => handleChange('name', e.target.value)}
            error={fieldErrors['name']}
            disabled={isSubmitting}
            placeholder="Jane Doe"
          />

          <TextField
            id="lead-email"
            name="email"
            type="email"
            label="Email Address"
            required
            value={values.email}
            onChange={(e) => handleChange('email', e.target.value)}
            error={fieldErrors['email']}
            disabled={isSubmitting}
            placeholder="jane@example.com"
          />
        </div>

        {/* Row 2: Company and Phone */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TextField
            id="lead-company"
            name="company"
            label="Company / Organization"
            value={values.company}
            onChange={(e) => handleChange('company', e.target.value)}
            error={fieldErrors['company']}
            disabled={isSubmitting}
            placeholder="Acme Corp"
          />

          <TextField
            id="lead-phone"
            name="phone"
            type="tel"
            label="Phone Number"
            value={values.phone}
            onChange={(e) => handleChange('phone', e.target.value)}
            error={fieldErrors['phone']}
            disabled={isSubmitting}
            placeholder="+1 (555) 000-0000"
          />
        </div>

        {/* Row 3: Interest and Service */}
        <div
          className={`grid grid-cols-1 ${
            lockedService || serviceOptions.length > 0 ? 'md:grid-cols-2' : ''
          } gap-4`}
        >
          <Select
            id="lead-interestCategory"
            name="interestCategory"
            label="Area of Interest"
            required
            placeholder="Select an area..."
            options={INTEREST_OPTIONS}
            value={values.interestCategory}
            onChange={(e) => handleChange('interestCategory', e.target.value)}
            error={fieldErrors['interestCategory']}
            disabled={isSubmitting}
          />

          {lockedService ? (
            <div className="w-full">
              <span className="block text-sm font-medium text-ink mb-1.5">
                Service
              </span>
              <div
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-btn bg-surface border border-border text-ink text-sm flex items-center select-none"
                data-testid="locked-service"
              >
                {lockedService.title}
              </div>
            </div>
          ) : serviceOptions.length > 0 ? (
            <Select
              id="lead-serviceSlug"
              name="serviceSlug"
              label="Specific Service"
              placeholder="Select a service (optional)..."
              options={serviceOptions}
              value={values.serviceSlug}
              onChange={(e) => handleChange('serviceSlug', e.target.value)}
              error={fieldErrors['serviceSlug']}
              disabled={isSubmitting}
            />
          ) : null}
        </div>

        {/* Row 4: Message */}
        <TextArea
          id="lead-message"
          name="message"
          label="Message"
          required
          rows={5}
          value={values.message}
          onChange={(e) => handleChange('message', e.target.value)}
          error={fieldErrors['message']}
          disabled={isSubmitting}
          placeholder="Please describe your security scope, objectives, or questions..."
        />

        {/* Row 5: Consent Checkbox */}
        <Checkbox
          id="lead-consent"
          name="consent"
          required
          label={
            <>
              I consent to the collection and processing of my details in accordance with the{' '}
              <Link
                href="/privacy"
                className="text-red underline hover:text-carbon focus:outline-none focus:ring-1 focus:ring-red rounded"
              >
                Privacy Policy
              </Link>
              .
            </>
          }
          checked={values.consent}
          onChange={(e) => handleChange('consent', e.target.checked)}
          error={fieldErrors['consent']}
          disabled={isSubmitting}
        />

        {/* Honeypot field (D12): Neutral name, off-screen, hidden from AT & keyboard */}
        <div
          data-honeypot
          aria-hidden="true"
          className="absolute -top-[9999px] -left-[9999px] opacity-0 h-0 w-0 overflow-hidden pointer-events-none"
        >
          <label htmlFor="lead-q_hx7">Verification</label>
          <input
            type="text"
            id="lead-q_hx7"
            name="q_hx7"
            tabIndex={-1}
            autoComplete="off"
            value={values.honeypot}
            onChange={(e) => handleChange('honeypot', e.target.value)}
          />
        </div>

        {/* Row 6: Turnstile CAPTCHA Widget */}
        <TurnstileWidget
          siteKey={siteKey}
          onTokenChange={setTurnstileToken}
          resetTrigger={resetTrigger}
          contactEmail={cleanEmail}
        />

        {/* Row 7: Submit Button */}
        <div>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full md:w-auto"
            disabled={isSubmitting || !turnstileToken}
          >
            {isSubmitting ? 'Sending...' : 'Send Message'}
          </Button>
        </div>
      </form>
    </div>
  );
}
