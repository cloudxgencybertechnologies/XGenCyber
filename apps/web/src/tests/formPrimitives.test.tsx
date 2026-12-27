/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  TextField,
  TextArea,
  Select,
  Checkbox,
  FormMessage,
} from '../components/form/index';

describe('Item D: Accessible Form Primitives', () => {
  describe('TextField', () => {
    it('renders input with linked label and required text in label', () => {
      render(
        <TextField
          id="test-name"
          name="name"
          label="Full Name"
          required
        />
      );

      const input = screen.getByLabelText(/Full Name/i);
      expect(input).toBeDefined();
      expect(input.id).toBe('test-name');
      expect(input.getAttribute('name')).toBe('name');

      // Check required indicator exists in text
      const label = screen.getByText(/Full Name/i);
      expect(label.textContent).toContain('(required)');
    });

    it('sets aria-invalid and aria-describedby when error is present', () => {
      render(
        <TextField
          id="test-email"
          name="email"
          label="Email Address"
          error="Please enter a valid email address."
        />
      );

      const input = screen.getByLabelText(/Email Address/i);
      expect(input.getAttribute('aria-invalid')).toBe('true');
      const describedBy = input.getAttribute('aria-describedby');
      expect(describedBy).toBeTruthy();

      const errorEl = document.getElementById(describedBy!);
      expect(errorEl?.textContent).toBe('Please enter a valid email address.');
    });

    it('has minimum 44px touch target height and focus ring styling', () => {
      render(<TextField id="test-target" name="target" label="Target" />);
      const input = screen.getByLabelText(/Target/i);
      expect(input.className).toContain('min-h-[44px]');
      expect(input.className).toContain('focus:ring-2');
    });
  });

  describe('TextArea', () => {
    it('renders textarea with linked label, required text, and aria attributes', () => {
      render(
        <TextArea
          id="test-message"
          name="message"
          label="Project Details"
          required
          error="Message is required."
        />
      );

      const textarea = screen.getByLabelText(/Project Details/i);
      expect(textarea.tagName.toLowerCase()).toBe('textarea');
      expect(textarea.getAttribute('aria-invalid')).toBe('true');
      expect(textarea.className).toContain('min-h-[44px]');

      const label = screen.getByText(/Project Details/i);
      expect(label.textContent).toContain('(required)');

      const describedBy = textarea.getAttribute('aria-describedby');
      expect(describedBy).toBeTruthy();
      const errorEl = document.getElementById(describedBy!);
      expect(errorEl?.textContent).toBe('Message is required.');
    });
  });

  describe('Select', () => {
    it('renders select with options and accessible labeling', () => {
      const options = [
        { value: 'security', label: 'Cybersecurity' },
        { value: 'ai', label: 'AI Solutions' },
      ];
      render(
        <Select
          id="test-category"
          name="category"
          label="Area of Interest"
          options={options}
          required
          error="Please select an area."
        />
      );

      const select = screen.getByLabelText(/Area of Interest/i);
      expect(select.tagName.toLowerCase()).toBe('select');
      expect(select.getAttribute('aria-invalid')).toBe('true');
      expect(select.className).toContain('min-h-[44px]');

      const label = screen.getByText(/Area of Interest/i);
      expect(label.textContent).toContain('(required)');

      const optElements = screen.getAllByRole('option');
      expect(optElements.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Checkbox', () => {
    it('renders checkbox within 44px touch target label and aria attributes', () => {
      render(
        <Checkbox
          id="test-consent"
          name="consent"
          label="I agree to the privacy policy"
          required
          error="You must consent before submitting."
        />
      );

      const checkbox = screen.getByRole('checkbox');
      expect(checkbox.id).toBe('test-consent');
      expect(checkbox.getAttribute('aria-invalid')).toBe('true');

      const labelWrapper = checkbox.closest('label');
      expect(labelWrapper?.className).toContain('min-h-[44px]');
      expect(labelWrapper?.textContent).toContain('(required)');

      const describedBy = checkbox.getAttribute('aria-describedby');
      expect(describedBy).toBeTruthy();
      const errorEl = document.getElementById(describedBy!);
      expect(errorEl?.textContent).toBe('You must consent before submitting.');
    });
  });

  describe('FormMessage', () => {
    it('renders error banner with role="alert" and assertive live region', () => {
      render(
        <FormMessage type="error">
          Security check failed. Please complete the verification again.
        </FormMessage>
      );

      const alert = screen.getByRole('alert');
      expect(alert.textContent).toContain('Security check failed');
      expect(alert.getAttribute('aria-live')).toBe('assertive');
      expect(alert.className).toContain('text-danger-text');
    });

    it('renders success banner with role="status" and polite live region', () => {
      render(
        <FormMessage type="success">
          Your message has been sent successfully.
        </FormMessage>
      );

      const status = screen.getByRole('status');
      expect(status.textContent).toContain('Your message has been sent');
      expect(status.getAttribute('aria-live')).toBe('polite');
      expect(status.className).toContain('text-success-text');
    });
  });
});
