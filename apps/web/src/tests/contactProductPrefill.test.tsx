/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { resolveProductPrefill } from '../app/contact/page';
import { LeadForm } from '../components/form/LeadForm';
import { getPublishedProducts } from '../lib/products';

describe('Contact Product Prefill (M12-2 ITEM D)', () => {
  afterEach(cleanup);

  it('resolves exact prefill for all 15 published portfolio products', () => {
    const published = getPublishedProducts();
    expect(published.length).toBe(15);
    for (const prod of published) {
      const prefill = resolveProductPrefill(prod.slug);
      expect(prefill).toBe(`I'm interested in ${prod.name}.`);
    }
  });

  it('resolves exact prefill for known product slugs from products.json', () => {
    expect(resolveProductPrefill('password-audit-tool')).toBe(
      "I'm interested in Password Audit Tool.",
    );
    expect(resolveProductPrefill('ai-phishing-detection-system')).toBe(
      "I'm interested in AI Phishing Detection System.",
    );
    expect(resolveProductPrefill('threat-intelligence-platform')).toBe(
      "I'm interested in Threat Intelligence Platform.",
    );
  });

  it('returns empty string for unknown or absent product slug without throwing', () => {
    expect(resolveProductPrefill(undefined)).toBe('');
    expect(resolveProductPrefill('')).toBe('');
    expect(resolveProductPrefill('unknown-product-xyz')).toBe('');
  });

  it('rejects script-like and malicious query strings without reflecting them', () => {
    const malicious = '<script>alert(1)</script>';
    expect(resolveProductPrefill(malicious)).toBe('');
    expect(resolveProductPrefill('password-audit-tool" onclick="alert(1)'))
      .toBe('');
  });

  it('renders LeadForm with prefilled message in textarea and allows user editing', () => {
    const prefilled = "I'm interested in Password Audit Tool.";
    render(
      <LeadForm
        apiOrigin="http://127.0.0.1:4000"
        siteKey="1x00000000000000000000AA"
        prefilledMessage={prefilled}
      />,
    );

    const textarea = screen.getByLabelText(/message/i) as HTMLTextAreaElement;
    expect(textarea.value).toBe(prefilled);

    // User can edit or remove
    fireEvent.change(textarea, {
      target: { value: "I'm interested in Password Audit Tool. Also pricing." },
    });
    expect(textarea.value).toBe(
      "I'm interested in Password Audit Tool. Also pricing.",
    );

    fireEvent.change(textarea, { target: { value: '' } });
    expect(textarea.value).toBe('');
  });
});
