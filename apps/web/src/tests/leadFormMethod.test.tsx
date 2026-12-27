/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { LeadForm } from '../components/form/LeadForm';

afterEach(() => {
  cleanup();
});

describe('M9-5 ITEM A: LeadForm method and submission guard', () => {
  const defaultProps = {
    apiOrigin: 'http://localhost:4000',
    siteKey: '1x00000000000000000000AA',
    contactEmail: 'contact@example.com',
    services: [{ slug: 'cloud-pentest', title: 'Cloud Pentest' }],
  };

  it('server-renders <form> with explicit method="post" to prevent sensitive query parameters on unhydrated/no-JS submit', () => {
    // 1. SSR HTML assertion (renderToString)
    const ssrHtml = renderToString(<LeadForm {...defaultProps} />);
    expect(ssrHtml).toMatch(/<form[^>]*\bmethod=["']post["']/i);

    // 2. DOM attribute assertion
    render(<LeadForm {...defaultProps} />);
    const form = screen.getByRole('form', { name: /Contact and Consultation Request Form/i });
    expect(form.getAttribute('method')).toBe('post');
  });

  it('calls preventDefault on form submit in JavaScript client', () => {
    render(<LeadForm {...defaultProps} />);
    const form = screen.getByRole('form', { name: /Contact and Consultation Request Form/i });

    const event = new Event('submit', { bubbles: true, cancelable: true });
    const preventDefaultSpy = vi.spyOn(event, 'preventDefault');

    fireEvent(form, event);

    expect(preventDefaultSpy).toHaveBeenCalled();
  });
});
