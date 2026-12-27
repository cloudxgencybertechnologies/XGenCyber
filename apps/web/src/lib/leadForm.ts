import { InterestCategories } from '@site/shared';

export interface ClientLeadFormValues {
  name: string;
  email: string;
  company?: string;
  phone?: string;
  interestCategory: string;
  serviceSlug?: string;
  message: string;
  consent: boolean;
  honeypot?: string;
}

export interface FormResponseMapping {
  bannerMessage?: string;
  fieldErrors?: Record<string, string>;
  shouldResetWidget: boolean;
  isSuccess: boolean;
  focusField?: string;
}

const FIELD_ORDER = [
  'name',
  'email',
  'company',
  'phone',
  'interestCategory',
  'serviceSlug',
  'message',
  'consent',
] as const;

export function validateLeadForm(
  values: ClientLeadFormValues
): Record<string, string> {
  const errors: Record<string, string> = {};

  const trimmedName = values.name.trim();
  if (!trimmedName) {
    errors['name'] = 'Full name is required.';
  } else if (trimmedName.length < 2) {
    errors['name'] = 'Name must be at least 2 characters.';
  } else if (trimmedName.length > 100) {
    errors['name'] = 'Name cannot exceed 100 characters.';
  }

  const trimmedEmail = values.email.trim();
  if (!trimmedEmail) {
    errors['email'] = 'Email address is required.';
  } else if (
    !/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/.test(
      trimmedEmail
    ) ||
    trimmedEmail.length > 254
  ) {
    errors['email'] = 'Please enter a valid email address.';
  }

  if (values.company && values.company.trim().length > 120) {
    errors['company'] = 'Company name cannot exceed 120 characters.';
  }

  if (values.phone && values.phone.trim().length > 30) {
    errors['phone'] = 'Phone number cannot exceed 30 characters.';
  }

  if (!values.interestCategory) {
    errors['interestCategory'] = 'Please select an area of interest.';
  } else if (!InterestCategories.includes(values.interestCategory as (typeof InterestCategories)[number])) {
    errors['interestCategory'] = 'Please select a valid area of interest.';
  }

  const trimmedMsg = values.message.trim();
  if (!trimmedMsg) {
    errors['message'] = 'Message is required.';
  } else if (trimmedMsg.length < 10) {
    errors['message'] = 'Message must be at least 10 characters.';
  } else if (trimmedMsg.length > 2000) {
    errors['message'] = 'Message cannot exceed 2000 characters.';
  }

  if (!values.consent) {
    errors['consent'] = 'You must agree to the privacy policy to submit.';
  }

  return errors;
}

export interface ApiErrorPayload {
  data?: unknown;
  error?: {
    code?: string;
    message?: string;
    details?: Array<{ field?: string; path?: string; code?: string; message?: string }>;
  };
}

export function mapApiResponse(
  status: number,
  data?: ApiErrorPayload | null,
  headers?: { get: (name: string) => string | null } | Headers,
  contactEmail?: string
): FormResponseMapping {
  // Clean contactEmail: only use if provided and contains no bracket placeholders
  const cleanEmail =
    contactEmail && !contactEmail.includes('[') ? contactEmail.trim() : undefined;

  // 201 Created -> success message, clear form, no promise about response time, reset widget
  if (status === 201) {
    return {
      isSuccess: true,
      shouldResetWidget: true,
      bannerMessage:
        'Thank you for reaching out. We have received your message and will review it shortly.',
    };
  }

  // 400 Bad Request
  if (status === 400) {
    const errorCode = data?.error?.code;
    const errorMessage = data?.error?.message;

    if (errorCode === 'CAPTCHA_FAILED') {
      return {
        isSuccess: false,
        shouldResetWidget: true,
        bannerMessage:
          'Security check failed. Please complete the verification again.',
      };
    }

    if (
      errorMessage === 'Invalid service selected' ||
      data?.error?.details?.some((d) =>
        Boolean(d.message?.includes('Invalid service selected'))
      )
    ) {
      return {
        isSuccess: false,
        shouldResetWidget: true,
        bannerMessage: 'The selected service is no longer available.',
      };
    }

    if (errorCode === 'VALIDATION_ERROR' && Array.isArray(data?.error?.details)) {
      const fieldErrors: Record<string, string> = {};
      let hasUnknownField = false;

      for (const item of data.error.details) {
        const fieldName = item.field ?? item.path;
        if (typeof fieldName === 'string' && FIELD_ORDER.includes(fieldName as (typeof FIELD_ORDER)[number])) {
          fieldErrors[fieldName] = item.message || 'Invalid value.';
        } else {
          hasUnknownField = true;
        }
      }

      // Find first errored field in DOM order
      const focusField = FIELD_ORDER.find((f) => fieldErrors[f]);

      let bannerMessage: string | undefined;
      if (hasUnknownField) {
        bannerMessage =
          'Security check failed. Please complete the verification again.';
      } else if (Object.keys(fieldErrors).length === 0) {
        bannerMessage = 'Please check the form for errors and try again.';
      }

      return {
        isSuccess: false,
        shouldResetWidget: true,
        fieldErrors: Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
        bannerMessage,
        focusField,
      };
    }

    return {
      isSuccess: false,
      shouldResetWidget: true,
      bannerMessage:
        errorMessage || 'Please check the form for errors and try again.',
    };
  }

  // 403 Forbidden
  if (status === 403) {
    return {
      isSuccess: false,
      shouldResetWidget: true,
      bannerMessage: 'Your message could not be sent from this page.',
    };
  }

  // 429 Rate limited
  // The rate limiter runs before CAPTCHA, so the token has not been consumed yet and remains unused.
  // We do NOT reset the widget on 429 so the user does not need to redo validation after rate limiting.
  if (status === 429) {
    const retryHeader = headers?.get ? headers.get('Retry-After') : undefined;
    let bannerMessage = 'Too many submissions. Please try again later.';

    if (retryHeader && /^\d+$/.test(retryHeader.trim())) {
      const seconds = parseInt(retryHeader.trim(), 10);
      if (seconds > 0) {
        const minutes = Math.max(1, Math.ceil(seconds / 60));
        const unit = minutes === 1 ? 'minute' : 'minutes';
        bannerMessage = `Too many submissions. Please try again in about ${minutes} ${unit}.`;
      }
    }

    return {
      isSuccess: false,
      shouldResetWidget: false,
      bannerMessage,
    };
  }

  // 503 Service Unavailable
  if (status === 503) {
    return {
      isSuccess: false,
      shouldResetWidget: true,
      bannerMessage:
        'The verification service is temporarily unavailable. Please try again shortly.',
    };
  }

  // 413 or other 4xx
  if (status >= 400 && status < 500) {
    return {
      isSuccess: false,
      shouldResetWidget: true,
      bannerMessage: cleanEmail
        ? `We could not process your submission. Please try again shortly or contact us at ${cleanEmail}.`
        : 'We could not process your submission. Please check your details and try again.',
    };
  }

  // 5xx and network / CORS failure
  return {
    isSuccess: false,
    shouldResetWidget: true,
    bannerMessage: cleanEmail
      ? `An unexpected error occurred. Please try again shortly or contact us at ${cleanEmail}.`
      : 'An unexpected error occurred. Please try again shortly.',
  };
}
