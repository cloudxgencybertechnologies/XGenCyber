import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { FaqsPage } from '../pages/FaqsPage.js';
import type { Faq } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('FAQs Page & Filterable List (ITEM E, D2-D4)', () => {
  const originalFetch = globalThis.fetch;

  const mockFaqs: Faq[] = [
    {
      id: '64f1a2b3c4d5e6f7a8b9c0d1',
      question: 'What is incident response SLA?',
      answer: 'We respond to critical incidents within 15 minutes.',
      scope: 'home',
      order: 1,
      status: 'published',
      revision: 2,
    },
    {
      id: '64f1a2b3c4d5e6f7a8b9c0d2',
      question: 'How do you handle client data isolation?',
      answer: 'Client telemetry is isolated in encrypted tenancies.',
      scope: 'company',
      order: 2,
      status: 'draft',
      revision: 0,
    },
  ];

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const renderWithRouter = (initialUrl = '/faqs') => {
    return render(
      <MemoryRouter initialEntries={[initialUrl]}>
        <Routes>
          <Route path="/faqs" element={<FaqsPage />} />
        </Routes>
      </MemoryRouter>,
    );
  };

  it('renders table with columns, caption, th scope, and note', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: mockFaqs }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = mockFetch;

    renderWithRouter();

    expect(
      await screen.findByText(/only published faqs appear on the public site/i),
    ).toBeTruthy();

    const table = screen.getByRole('table');
    expect(table).toBeTruthy();

    // Check table headers
    const ths = screen.getAllByRole('columnheader');
    const headerTexts = ths.map((th) => th.textContent?.trim());
    expect(headerTexts).toContain('Question');
    expect(headerTexts).toContain('Scope');
    expect(headerTexts).toContain('Order');
    expect(headerTexts).toContain('Status');
    expect(headerTexts).toContain('Revision');
    expect(headerTexts).toContain('Actions');

    // Check rendered rows
    expect(screen.getByText('What is incident response SLA?')).toBeTruthy();
    expect(screen.getByText('How do you handle client data isolation?')).toBeTruthy();
    expect(screen.getByText('Published')).toBeTruthy();
    expect(screen.getByText('Draft')).toBeTruthy();
  });

  it('scope filter Select updates URL and triggers filtered request', async () => {
    let capturedUrl = '';
    const mockFetch = vi.fn().mockImplementation((url: string | URL) => {
      capturedUrl = String(url);
      return Promise.resolve(
        new Response(JSON.stringify({ data: [mockFaqs[1]!] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });
    globalThis.fetch = mockFetch;

    renderWithRouter();

    expect(await screen.findByRole('table')).toBeTruthy();
    expect(capturedUrl).toBe('/api/v1/admin/faqs');

    // Change filter to Company
    const filterSelect = screen.getByLabelText(/filter by scope/i);
    fireEvent.change(filterSelect, { target: { value: 'company' } });

    await waitFor(() => {
      expect(capturedUrl).toBe('/api/v1/admin/faqs?scope=company');
    });
  });

  it('invalid scope in URL falls back to All scopes and fetches unfiltered', async () => {
    let capturedUrl = '';
    const mockFetch = vi.fn().mockImplementation((url: string | URL) => {
      capturedUrl = String(url);
      return Promise.resolve(
        new Response(JSON.stringify({ data: mockFaqs }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });
    globalThis.fetch = mockFetch;

    renderWithRouter('/faqs?scope=invalid_malicious_scope');

    expect(await screen.findByRole('table')).toBeTruthy();
    // Must fall back to All scopes (unfiltered API call)
    expect(capturedUrl).toBe('/api/v1/admin/faqs');
  });

  it('renders "No FAQs yet" when unfiltered list is empty', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = mockFetch;

    renderWithRouter();

    expect(await screen.findByText(/no faqs yet/i)).toBeTruthy();
  });

  it('renders "No FAQs in this scope" when filtered list is empty', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = mockFetch;

    renderWithRouter('/faqs?scope=contact');

    expect(await screen.findByText(/no faqs in this scope/i)).toBeTruthy();
  });

  it('renders error state and retry button on fetch failure', async () => {
    let callCount = 0;
    const mockFetch = vi.fn().mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: 'SERVER_ERROR', message: 'Database connection failed' },
            }),
            { status: 500, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ data: mockFaqs }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });
    globalThis.fetch = mockFetch;

    renderWithRouter();

    expect(await screen.findByText(/database connection failed/i)).toBeTruthy();

    const retryBtn = screen.getByRole('button', { name: /retry/i });
    fireEvent.click(retryBtn);

    expect(await screen.findByText('What is incident response SLA?')).toBeTruthy();
    expect(callCount).toBe(2);
  });
});
