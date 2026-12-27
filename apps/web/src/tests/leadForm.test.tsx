/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import {
  mapApiResponse,
  validateLeadForm,
  type ClientLeadFormValues,
} from '../lib/leadForm';
import { LeadForm } from '../components/form/LeadForm';
import { TurnstileWidget } from '../components/form/TurnstileWidget';

describe('Item E: LeadForm State Machine, Validation & Error Mapping (D9, D11, D12)', () => {
  describe('Client Validation (validateLeadForm)', () => {
    it('validates required fields: name, email, interestCategory, message, consent', () => {
      const emptyValues: ClientLeadFormValues = {
        name: '',
        email: '',
        company: '',
        phone: '',
        interestCategory: '',
        serviceSlug: '',
        message: '',
        consent: false,
        honeypot: '',
      };

      const errors = validateLeadForm(emptyValues);
      expect(errors['name']).toBeDefined();
      expect(errors['email']).toBeDefined();
      expect(errors['interestCategory']).toBeDefined();
      expect(errors['message']).toBeDefined();
      expect(errors['consent']).toBeDefined();
    });

    it('validates name minimum 2 characters', () => {
      const errors = validateLeadForm({
        name: 'A',
        email: 'test@example.com',
        company: '',
        phone: '',
        interestCategory: 'security',
        serviceSlug: '',
        message: 'This is a message longer than ten characters.',
        consent: true,
        honeypot: '',
      });
      expect(errors['name']).toContain('at least 2 characters');
    });

    it('validates valid email format', () => {
      const errors = validateLeadForm({
        name: 'Alice',
        email: 'invalid-email',
        company: '',
        phone: '',
        interestCategory: 'ai',
        serviceSlug: '',
        message: 'This is a message longer than ten characters.',
        consent: true,
        honeypot: '',
      });
      expect(errors['email']).toContain('valid email');
    });

    it('returns empty errors for valid payload', () => {
      const validValues: ClientLeadFormValues = {
        name: 'Alice Johnson',
        email: 'alice@example.com',
        company: 'ACME Corp',
        phone: '+1 555-0199',
        interestCategory: 'security',
        serviceSlug: 'web-application-penetration-testing',
        message: 'We are interested in a penetration test of our core platform.',
        consent: true,
        honeypot: '',
      };
      const errors = validateLeadForm(validValues);
      expect(Object.keys(errors)).toHaveLength(0);
    });
  });

  describe('D9 Form Contract Message Mapping (mapApiResponse)', () => {
    it('201 -> success message, shouldResetWidget: true, isSuccess: true, no response time promise', () => {
      const result = mapApiResponse(201, { data: { id: 'lead-123' } }, undefined);
      expect(result.isSuccess).toBe(true);
      expect(result.shouldResetWidget).toBe(true);
      expect(result.bannerMessage).toBeDefined();
      // Must not promise response time
      expect(result.bannerMessage).not.toContain('24 hours');
      expect(result.bannerMessage).not.toContain('business days');
    });

    it('400 VALIDATION_ERROR with real details shape [{ field, message }] -> field error, focusField, and NO banner', () => {
      const result = mapApiResponse(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: [{ field: 'email', message: 'Invalid email' }],
        },
      });
      expect(result.isSuccess).toBe(false);
      expect(result.shouldResetWidget).toBe(true);
      expect(result.fieldErrors?.['email']).toBe('Invalid email');
      expect(result.focusField).toBe('email');
      expect(result.bannerMessage).toBeUndefined();
    });

    it('400 VALIDATION_ERROR with field turnstileToken -> banner and resets widget', () => {
      const result = mapApiResponse(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: [{ field: 'turnstileToken', message: 'Token invalid' }],
        },
      });
      expect(result.isSuccess).toBe(false);
      expect(result.shouldResetWidget).toBe(true);
      expect(result.bannerMessage).toContain('Security check failed');
      expect(result.fieldErrors).toBeUndefined();
    });

    it('400 VALIDATION_ERROR with mixed known and unknown fields -> field error and banner', () => {
      const result = mapApiResponse(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: [
            { field: 'email', message: 'Invalid email' },
            { field: 'turnstileToken', message: 'Token expired' },
          ],
        },
      });
      expect(result.isSuccess).toBe(false);
      expect(result.shouldResetWidget).toBe(true);
      expect(result.fieldErrors?.['email']).toBe('Invalid email');
      expect(result.focusField).toBe('email');
      expect(result.bannerMessage).toContain('Security check failed');
    });

    it('400 VALIDATION_ERROR "Invalid service selected" -> banner "The selected service is no longer available."', () => {
      const result = mapApiResponse(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid service selected',
        },
      });
      expect(result.isSuccess).toBe(false);
      expect(result.shouldResetWidget).toBe(true);
      expect(result.bannerMessage).toBe('The selected service is no longer available.');
    });

    it('400 CAPTCHA_FAILED -> banner "Security check failed. Please complete the verification again."', () => {
      const result = mapApiResponse(400, {
        error: {
          code: 'CAPTCHA_FAILED',
          message: 'Verification failed',
        },
      });
      expect(result.isSuccess).toBe(false);
      expect(result.shouldResetWidget).toBe(true);
      expect(result.bannerMessage).toBe('Security check failed. Please complete the verification again.');
    });

    it('403 -> banner "Your message could not be sent from this page."', () => {
      const result = mapApiResponse(403, { error: { code: 'FORBIDDEN' } });
      expect(result.isSuccess).toBe(false);
      expect(result.shouldResetWidget).toBe(true);
      expect(result.bannerMessage).toBe('Your message could not be sent from this page.');
    });

    it('413 and any other 4xx -> generic banner and resets widget', () => {
      const result413 = mapApiResponse(413, {});
      expect(result413.isSuccess).toBe(false);
      expect(result413.shouldResetWidget).toBe(true);
      expect(result413.bannerMessage).toBeTruthy();
    });

    it('429 with valid positive Retry-After -> rounded up minutes, does NOT reset widget (D9)', () => {
      const headers = new Headers({ 'Retry-After': '125' }); // 125s -> 3 minutes
      const result = mapApiResponse(429, {}, headers);
      expect(result.isSuccess).toBe(false);
      expect(result.shouldResetWidget).toBe(false); // limiter runs before captcha, token unused
      expect(result.bannerMessage).toBe('Too many submissions. Please try again in about 3 minutes.');
    });

    it('429 with minimum 1 minute rounding when Retry-After is small (singular)', () => {
      const headers = new Headers({ 'Retry-After': '15' }); // 15s -> 1 minute
      const result = mapApiResponse(429, {}, headers);
      expect(result.bannerMessage).toBe('Too many submissions. Please try again in about 1 minute.');
    });

    it('429 missing or invalid Retry-After -> "Too many submissions. Please try again later.", does NOT reset widget', () => {
      const result = mapApiResponse(429, {}, undefined);
      expect(result.isSuccess).toBe(false);
      expect(result.shouldResetWidget).toBe(false);
      expect(result.bannerMessage).toBe('Too many submissions. Please try again later.');
    });

    it('503 -> banner "The verification service is temporarily unavailable. Please try again shortly."', () => {
      const result = mapApiResponse(503, {});
      expect(result.isSuccess).toBe(false);
      expect(result.shouldResetWidget).toBe(true);
      expect(result.bannerMessage).toBe('The verification service is temporarily unavailable. Please try again shortly.');
    });

    it('5xx and network error -> generic banner, mentions contact email only when provided and not bracketed', () => {
      const withEmail = mapApiResponse(500, {}, undefined, 'contact@example.com');
      expect(withEmail.bannerMessage).toContain('contact@example.com');

      const withPlaceholder = mapApiResponse(500, {}, undefined, '[CONTACT_EMAIL]');
      expect(withPlaceholder.bannerMessage).not.toContain('[');
    });
  });

  describe('LeadForm Component & Interactions (D11, D12)', () => {
    let fetchSpy: ReturnType<typeof vi.spyOn>;
    let mockReset: ReturnType<typeof vi.fn>;
    let mockRemove: ReturnType<typeof vi.fn>;
    let mockRender: ReturnType<typeof vi.fn>;

    const defaultProps = {
      apiOrigin: 'http://localhost:4000',
      siteKey: '1x00000000000000000000AA',
      contactEmail: 'security@example.com',
    };

    beforeEach(() => {
      fetchSpy = vi.spyOn(globalThis, 'fetch');
      localStorage.clear();
      sessionStorage.clear();

      mockReset = vi.fn();
      mockRemove = vi.fn();
      mockRender = vi.fn((_container, params) => {
        // Automatically provide token
        params.callback?.('valid-test-token');
        return 'widget-123';
      });

      window.turnstile = {
        render: mockRender as unknown as NonNullable<typeof window.turnstile>['render'],
        reset: mockReset as unknown as NonNullable<typeof window.turnstile>['reset'],
        remove: mockRemove as unknown as NonNullable<typeof window.turnstile>['remove'],
      };
    });

    afterEach(() => {
      cleanup();
      fetchSpy.mockRestore();
      delete window.turnstile;
    });

    it('renders all form inputs with accessible labels and marks required in text', () => {
      render(<LeadForm {...defaultProps} />);

      expect(screen.getByLabelText(/Full Name/i)).toBeDefined();
      expect(screen.getByLabelText(/Email Address/i)).toBeDefined();
      expect(screen.getByLabelText(/Area of Interest/i)).toBeDefined();
      expect(screen.getByLabelText(/^Message/i)).toBeDefined();
      expect(screen.getByRole('checkbox')).toBeDefined();

      // Required markings
      expect(screen.getByText(/Full Name/i).textContent).toContain('(required)');
      expect(screen.getByText(/Email Address/i).textContent).toContain('(required)');
    });

    it('honeypot is hidden from AT and keyboard, with neutral name and aria-hidden wrapper (D12)', () => {
      render(<LeadForm {...defaultProps} />);

      const honeypotWrapper = document.querySelector('[data-honeypot]');
      expect(honeypotWrapper).not.toBeNull();
      expect(honeypotWrapper?.getAttribute('aria-hidden')).toBe('true');
      expect(honeypotWrapper?.hasAttribute('tabindex')).toBe(false);
      const honeypotInput = honeypotWrapper?.querySelector('input');
      expect(honeypotInput).not.toBeNull();
      expect(honeypotInput?.getAttribute('tabindex')).toBe('-1');
      expect(honeypotInput?.getAttribute('autocomplete')).toBe('off');

      // Neutral/meaningless name and id: must be 'q_hx7' and contain none of company, name, email, phone, url, site, web, address, org
      const hpName = honeypotInput?.getAttribute('name');
      const hpId = honeypotInput?.getAttribute('id');
      expect(hpName).toBe('q_hx7');
      expect(hpId).toBe('lead-q_hx7');
      const forbiddenTerms = ['company', 'name', 'email', 'phone', 'url', 'site', 'web', 'address', 'org'];
      for (const term of forbiddenTerms) {
        expect(hpName?.toLowerCase().includes(term)).toBe(false);
      }
    });

    it('submit button is disabled while no token exists', () => {
      // Mock render without firing callback
      mockRender.mockImplementationOnce(() => 'widget-without-token');
      render(<LeadForm {...defaultProps} />);

      const submitBtn = screen.getByRole('button', { name: /Send Message/i });
      expect(submitBtn.hasAttribute('disabled')).toBe(true);
    });

    it('201: clears form, resets widget, and writes nothing to localStorage, sessionStorage, or document.cookie', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { id: 'lead-1' } }), {
          status: 201,
          headers: { 'content-type': 'application/json' },
        })
      );

      render(<LeadForm {...defaultProps} />);

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice Doe' } });
      fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'alice@example.com' } });
      fireEvent.change(screen.getByLabelText(/Area of Interest/i), { target: { value: 'security' } });
      fireEvent.change(screen.getByLabelText(/^Message/i), { target: { value: 'Looking for a penetration test quote.' } });
      fireEvent.click(screen.getByRole('checkbox'));

      const submitBtn = screen.getByRole('button', { name: /Send Message/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText(/Thank you for reaching out/i)).toBeDefined();
        expect(mockReset).toHaveBeenCalled();
      });

      expect(localStorage.length).toBe(0);
      expect(sessionStorage.length).toBe(0);
      expect(document.cookie).toBe('');
    });

    it('400 details: maps field errors and resets widget', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Validation failed',
              details: [{ field: 'name', message: 'Name too short' }],
            },
          }),
          { status: 400, headers: { 'content-type': 'application/json' } }
        )
      );

      render(<LeadForm {...defaultProps} />);

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice' } });
      fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'alice@example.com' } });
      fireEvent.change(screen.getByLabelText(/Area of Interest/i), { target: { value: 'security' } });
      fireEvent.change(screen.getByLabelText(/^Message/i), { target: { value: 'Message with over ten characters.' } });
      fireEvent.click(screen.getByRole('checkbox'));

      fireEvent.click(screen.getByRole('button', { name: /Send Message/i }));

      await waitFor(() => {
        expect(screen.getByText('Name too short')).toBeDefined();
        expect(mockReset).toHaveBeenCalled();
      });
    });

    it('400 invalid service: shows banner and resets widget', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Invalid service selected',
            },
          }),
          { status: 400, headers: { 'content-type': 'application/json' } }
        )
      );

      render(<LeadForm {...defaultProps} />);

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice' } });
      fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'alice@example.com' } });
      fireEvent.change(screen.getByLabelText(/Area of Interest/i), { target: { value: 'security' } });
      fireEvent.change(screen.getByLabelText(/^Message/i), { target: { value: 'Message with over ten characters.' } });
      fireEvent.click(screen.getByRole('checkbox'));

      fireEvent.click(screen.getByRole('button', { name: /Send Message/i }));

      await waitFor(() => {
        expect(screen.getByText('The selected service is no longer available.')).toBeDefined();
        expect(mockReset).toHaveBeenCalled();
      });
    });

    it('400 CAPTCHA_FAILED: shows security check banner and resets widget', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'CAPTCHA_FAILED',
              message: 'Captcha verification failed',
            },
          }),
          { status: 400, headers: { 'content-type': 'application/json' } }
        )
      );

      render(<LeadForm {...defaultProps} />);

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice' } });
      fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'alice@example.com' } });
      fireEvent.change(screen.getByLabelText(/Area of Interest/i), { target: { value: 'security' } });
      fireEvent.change(screen.getByLabelText(/^Message/i), { target: { value: 'Message with over ten characters.' } });
      fireEvent.click(screen.getByRole('checkbox'));

      fireEvent.click(screen.getByRole('button', { name: /Send Message/i }));

      await waitFor(() => {
        expect(screen.getByText('Security check failed. Please complete the verification again.')).toBeDefined();
        expect(mockReset).toHaveBeenCalled();
      });
    });

    it('403: shows forbidden banner and resets widget', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'FORBIDDEN' } }), {
          status: 403,
          headers: { 'content-type': 'application/json' },
        })
      );

      render(<LeadForm {...defaultProps} />);

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice' } });
      fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'alice@example.com' } });
      fireEvent.change(screen.getByLabelText(/Area of Interest/i), { target: { value: 'security' } });
      fireEvent.change(screen.getByLabelText(/^Message/i), { target: { value: 'Message with over ten characters.' } });
      fireEvent.click(screen.getByRole('checkbox'));

      fireEvent.click(screen.getByRole('button', { name: /Send Message/i }));

      await waitFor(() => {
        expect(screen.getByText('Your message could not be sent from this page.')).toBeDefined();
        expect(mockReset).toHaveBeenCalled();
      });
    });

    it('429: shows rate limit banner and does NOT reset widget (D9)', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'RATE_LIMITED' } }), {
          status: 429,
          headers: {
            'content-type': 'application/json',
            'Retry-After': '180',
          },
        })
      );

      render(<LeadForm {...defaultProps} />);

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice' } });
      fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'alice@example.com' } });
      fireEvent.change(screen.getByLabelText(/Area of Interest/i), { target: { value: 'security' } });
      fireEvent.change(screen.getByLabelText(/^Message/i), { target: { value: 'Message with over ten characters.' } });
      fireEvent.click(screen.getByRole('checkbox'));

      fireEvent.click(screen.getByRole('button', { name: /Send Message/i }));

      await waitFor(() => {
        expect(screen.getByText(/Too many submissions. Please try again in about 3 minutes./i)).toBeDefined();
      });
      // CRITICAL D9 REQUIREMENT: Limiter runs before CAPTCHA, token is unused -> do NOT reset widget
      expect(mockReset).not.toHaveBeenCalled();
    });

    it('429 keeps token: submit button is re-enabled, widget is not reset, and second submit sends the same token', async () => {
      fetchSpy
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ error: { code: 'RATE_LIMITED' } }), {
            status: 429,
            headers: {
              'content-type': 'application/json',
              'Retry-After': '60',
            },
          })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ data: { id: 'lead-2' } }), {
            status: 201,
            headers: { 'content-type': 'application/json' },
          })
        );

      render(<LeadForm {...defaultProps} />);

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice' } });
      fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'alice@example.com' } });
      fireEvent.change(screen.getByLabelText(/Area of Interest/i), { target: { value: 'security' } });
      fireEvent.change(screen.getByLabelText(/^Message/i), { target: { value: 'Message with over ten characters.' } });
      fireEvent.click(screen.getByRole('checkbox'));

      const submitBtn = screen.getByRole('button', { name: /Send Message/i });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText(/Too many submissions/i)).toBeDefined();
      });

      // Submit button is enabled again (not disabled)
      expect(submitBtn.hasAttribute('disabled')).toBe(false);
      // Widget was not reset
      expect(mockReset).not.toHaveBeenCalled();

      // Second submit sends same token
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(fetchSpy).toHaveBeenCalledTimes(2);
      });

      const secondCallBody = JSON.parse(fetchSpy.mock.calls[1][1]?.body as string);
      expect(secondCallBody.turnstileToken).toBe('valid-test-token');
    });

    it('503: shows service unavailable banner and resets widget', async () => {
      fetchSpy.mockResolvedValueOnce(
        new Response('Service Unavailable', {
          status: 503,
          headers: { 'content-type': 'text/plain' },
        })
      );

      render(<LeadForm {...defaultProps} />);

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice' } });
      fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'alice@example.com' } });
      fireEvent.change(screen.getByLabelText(/Area of Interest/i), { target: { value: 'security' } });
      fireEvent.change(screen.getByLabelText(/^Message/i), { target: { value: 'Message with over ten characters.' } });
      fireEvent.click(screen.getByRole('checkbox'));

      fireEvent.click(screen.getByRole('button', { name: /Send Message/i }));

      await waitFor(() => {
        expect(
          screen.getByText(
            'The verification service is temporarily unavailable. Please try again shortly.'
          )
        ).toBeDefined();
        expect(mockReset).toHaveBeenCalled();
      });
    });

    it('network error: shows generic banner and resets widget', async () => {
      fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));

      render(<LeadForm {...defaultProps} />);

      fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice' } });
      fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'alice@example.com' } });
      fireEvent.change(screen.getByLabelText(/Area of Interest/i), { target: { value: 'security' } });
      fireEvent.change(screen.getByLabelText(/^Message/i), { target: { value: 'Message with over ten characters.' } });
      fireEvent.click(screen.getByRole('checkbox'));

      fireEvent.click(screen.getByRole('button', { name: /Send Message/i }));

      await waitFor(() => {
        expect(screen.getByText(/An unexpected error occurred/i)).toBeDefined();
        expect(mockReset).toHaveBeenCalled();
      });
    });

    it('dev mode with no site key restores dev token after a reset', () => {
      const onTokenChange = vi.fn();
      const { rerender } = render(
        <TurnstileWidget onTokenChange={onTokenChange} resetTrigger={0} />
      );
      expect(onTokenChange).toHaveBeenCalledWith('dev-local-token');

      // Trigger reset
      rerender(
        <TurnstileWidget onTokenChange={onTokenChange} resetTrigger={1} />
      );
      expect(onTokenChange).toHaveBeenLastCalledWith('dev-local-token');
    });

    describe('Item F0: LeadForm adjustments', () => {
      it('locked service sends the slug and cannot be edited', async () => {
        fetchSpy.mockResolvedValueOnce(
          new Response(JSON.stringify({ ok: true }), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          })
        );

        render(
          <LeadForm
            {...defaultProps}
            lockedService={{ slug: 'cloud-security', title: 'Cloud Security Architecture' }}
          />
        );

        // Read-only text displayed labelled Service
        expect(screen.getByText('Cloud Security Architecture')).toBeDefined();
        expect(screen.getByText('Service')).toBeDefined();
        // No input or select exists for editing service
        expect(document.querySelector('input[name="serviceSlug"]')).toBeNull();
        expect(document.querySelector('select[name="serviceSlug"]')).toBeNull();

        // Submit form
        fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Alice' } });
        fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'alice@example.com' } });
        fireEvent.change(screen.getByLabelText(/Area of Interest/i), { target: { value: 'security' } });
        fireEvent.change(screen.getByLabelText(/^Message/i), { target: { value: 'Inquiry message exceeding 10 characters.' } });
        fireEvent.click(screen.getByRole('checkbox'));

        fireEvent.click(screen.getByRole('button', { name: /Send Message/i }));

        await waitFor(() => {
          expect(fetchSpy).toHaveBeenCalled();
          const callBody = JSON.parse(fetchSpy.mock.calls[0][1]?.body as string);
          expect(callBody.serviceSlug).toBe('cloud-security');
        });
      });

      it('no free-text service field exists when services is empty and lockedService is not set', () => {
        render(<LeadForm {...defaultProps} services={[]} />);
        expect(document.querySelector('[name="serviceSlug"]')).toBeNull();
        expect(document.getElementById('lead-serviceSlug')).toBeNull();
      });

      it('defaultInterestCategory sets initial interest value', () => {
        render(<LeadForm {...defaultProps} defaultInterestCategory="ai" />);
        const select = screen.getByLabelText(/Area of Interest/i) as HTMLSelectElement;
        expect(select.value).toBe('ai');
      });

      it('consent text links to /privacy with next/link', () => {
        render(<LeadForm {...defaultProps} />);
        const privacyLink = screen.getByRole('link', { name: /Privacy Policy/i });
        expect(privacyLink).toBeDefined();
        expect(privacyLink.getAttribute('href')).toBe('/privacy');
      });
    });
  });
});
