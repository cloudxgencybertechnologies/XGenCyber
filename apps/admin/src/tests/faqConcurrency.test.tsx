import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { FaqsPage } from '../pages/FaqsPage.js';
import { FaqModal } from '../pages/faqs/FaqModal.js';
import type { Faq } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('FAQ Concurrency & HTTP Edge Cases (ITEM G, D7)', () => {
  const originalFetch = globalThis.fetch;

  const mockFaq: Faq = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    question: 'What is incident response SLA?',
    answer: 'We respond to critical incidents within 15 minutes.',
    scope: 'home',
    order: 1,
    status: 'draft',
    revision: 2,
  };

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const renderFaqsPage = () => {
    return render(
      <MemoryRouter initialEntries={['/faqs']}>
        <Routes>
          <Route path="/faqs" element={<FaqsPage />} />
        </Routes>
      </MemoryRouter>,
    );
  };

  describe('409 Conflict Handling', () => {
    it('displays conflict alert, allows Keep editing, and asks confirmation on Reload latest when dirty', async () => {
      let listFetchCount = 0;
      const mockFetch = vi.fn().mockImplementation((url: string | URL, init?: RequestInit) => {
        const urlStr = String(url);
        if (urlStr.includes('/api/v1/admin/faqs') && (!init || !init.method || init.method === 'GET')) {
          listFetchCount++;
          return Promise.resolve(
            new Response(JSON.stringify({ data: [mockFaq] }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        if (init?.method === 'PATCH') {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: {
                  code: 'CONFLICT',
                  message: 'Document revision mismatch',
                },
              }),
              { status: 409, headers: { 'Content-Type': 'application/json' } },
            ),
          );
        }
        return Promise.reject(new Error(`Unhandled: ${urlStr}`));
      });
      globalThis.fetch = mockFetch;

      renderFaqsPage();
      expect(await screen.findByText('What is incident response SLA?')).toBeTruthy();
      expect(listFetchCount).toBe(1);

      fireEvent.click(screen.getByRole('button', { name: /edit what is incident response/i }));
      expect(await screen.findByRole('dialog')).toBeTruthy();

      const questionInput = screen.getByLabelText(/^question/i);
      fireEvent.change(questionInput, { target: { value: 'Modified Question Text' } });

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

      expect(await screen.findByText(/this faq was changed by someone else/i)).toBeTruthy();

      const keepEditingBtn = screen.getByRole('button', { name: /keep editing/i });
      fireEvent.click(keepEditingBtn);
      expect(screen.queryByText(/this faq was changed by someone else/i)).toBeNull();
      expect((screen.getByLabelText(/^question/i) as HTMLInputElement).value).toBe('Modified Question Text');

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
      expect(await screen.findByText(/this faq was changed by someone else/i)).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: /reload latest/i }));
      const discardDialog = await screen.findByRole('dialog', { name: /discard/i });
      expect(discardDialog).toBeTruthy();

      fireEvent.click(within(discardDialog).getByRole('button', { name: /discard/i }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(listFetchCount).toBe(2);
      });
    });
  });

  describe('404 Not Found Handling', () => {
    it('displays 404 message and refreshes list on edit 404', async () => {
      let listFetchCount = 0;
      const mockFetch = vi.fn().mockImplementation((url: string | URL, init?: RequestInit) => {
        const urlStr = String(url);
        if (urlStr.includes('/api/v1/admin/faqs') && (!init || !init.method || init.method === 'GET')) {
          listFetchCount++;
          return Promise.resolve(
            new Response(JSON.stringify({ data: [mockFaq] }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        if (init?.method === 'PATCH') {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: { code: 'NOT_FOUND', message: 'FAQ not found' },
              }),
              { status: 404, headers: { 'Content-Type': 'application/json' } },
            ),
          );
        }
        return Promise.reject(new Error(`Unhandled: ${urlStr}`));
      });
      globalThis.fetch = mockFetch;

      renderFaqsPage();
      expect(await screen.findByText('What is incident response SLA?')).toBeTruthy();
      expect(listFetchCount).toBe(1);

      fireEvent.click(screen.getByRole('button', { name: /edit what is incident response/i }));
      expect(await screen.findByRole('dialog')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

      expect(await screen.findByText(/this faq no longer exists/i)).toBeTruthy();
      await waitFor(() => {
        expect(listFetchCount).toBe(2);
      });
    });
  });

  describe('429 Rate Limiting', () => {
    it('shows retry countdown ONLY when retryAfterSeconds is present', async () => {
      const mockFetch = vi.fn().mockImplementation((_url: string | URL, init?: RequestInit) => {
        if (init?.method === 'PATCH') {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: {
                  code: 'RATE_LIMITED',
                  message: 'Too many requests',
                  retryAfterSeconds: 8,
                },
              }),
              {
                status: 429,
                headers: {
                  'Content-Type': 'application/json',
                  'Retry-After': '8',
                },
              },
            ),
          );
        }
        return Promise.resolve(new Response(JSON.stringify({ data: [mockFaq] }), { status: 200 }));
      });
      globalThis.fetch = mockFetch;

      render(
        <FaqModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          faq={mockFaq}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

      expect(
        await screen.findByText(/too many requests\. try again in 8 seconds\./i),
      ).toBeTruthy();
    });

    it('shows generic wait message without seconds when retryAfterSeconds is absent', async () => {
      const mockFetch = vi.fn().mockImplementation((_url: string | URL, init?: RequestInit) => {
        if (init?.method === 'PATCH') {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: {
                  code: 'RATE_LIMITED',
                  message: 'Too many requests',
                },
              }),
              { status: 429, headers: { 'Content-Type': 'application/json' } },
            ),
          );
        }
        return Promise.resolve(new Response(JSON.stringify({ data: [mockFaq] }), { status: 200 }));
      });
      globalThis.fetch = mockFetch;

      render(
        <FaqModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          faq={mockFaq}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

      expect(
        await screen.findByText(/too many requests\. please wait a moment and try again\./i),
      ).toBeTruthy();
    });
  });
});
