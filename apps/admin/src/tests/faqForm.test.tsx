import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FaqModal } from '../pages/faqs/FaqModal.js';
import { setCachedCsrfToken } from '../api/client.js';

describe('FAQ Modal Form & Validation (ITEM F, D5-D7)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('renders initial create form with default scope and Draft status', () => {
    render(
      <FaqModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        faq={null}
        defaultScope="company"
      />,
    );

    expect(screen.getByRole('heading', { name: /new faq/i })).toBeTruthy();
    expect((screen.getByLabelText(/^question/i) as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText(/^answer/i) as HTMLTextAreaElement).value).toBe('');
    expect((screen.getByLabelText(/scope/i) as HTMLSelectElement).value).toBe('company');
    expect((screen.getByLabelText(/status/i) as HTMLSelectElement).value).toBe('draft');
  });

  it('validates required fields client-side on submit and displays error summary with focus', async () => {
    render(
      <FaqModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        faq={null}
      />,
    );

    // Submit empty
    fireEvent.click(screen.getByRole('button', { name: /create faq/i }));

    // Error summary appears
    const summaryHeader = await screen.findByText(/please fix the following errors/i);
    expect(summaryHeader).toBeTruthy();

    // Check links in error summary
    const errorLinks = screen.getAllByRole('link');
    expect(errorLinks.length).toBeGreaterThan(0);
  });

  it('renders answer character counter and respects max 800', () => {
    render(
      <FaqModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        faq={null}
      />,
    );

    const textarea = screen.getByLabelText(/^answer/i) as HTMLTextAreaElement;
    expect(textarea.maxLength).toBe(800);
    expect(screen.getByText(/0 \/ 800/i)).toBeTruthy();

    fireEvent.change(textarea, { target: { value: 'Short answer' } });
    expect(screen.getByText(/12 \/ 800/i)).toBeTruthy();
  });

  it('maps server 400 validation error to field errors and summary', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request body',
            details: {
              question: { _errors: ['Question cannot contain angle brackets'] },
            },
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = mockFetch;

    render(
      <FaqModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        faq={null}
      />,
    );

    fireEvent.change(screen.getByLabelText(/^question/i), { target: { value: 'Valid Question Text' } });
    fireEvent.change(screen.getByLabelText(/^answer/i), { target: { value: 'Valid Answer Text' } });

    fireEvent.click(screen.getByRole('button', { name: /create faq/i }));

    const matching = await screen.findAllByText(/question cannot contain angle brackets/i);
    expect(matching.length).toBeGreaterThan(0);
  });
});
