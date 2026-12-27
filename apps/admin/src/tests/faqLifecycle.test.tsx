import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { FaqsPage } from '../pages/FaqsPage.js';
import { FaqModal } from '../pages/faqs/FaqModal.js';
import type { Faq } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('FAQ Lifecycle: Dirty Close, Delete Flow & Reopen (ITEM G, D8-D9)', () => {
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

  describe('Dirty-Close Confirmation', () => {
    it('prompts confirmation when closing modal with unsaved edits', async () => {
      const onClose = vi.fn();
      render(
        <FaqModal
          isOpen={true}
          onClose={onClose}
          onSuccess={vi.fn()}
          faq={mockFaq}
        />,
      );

      const questionInput = screen.getByLabelText(/^question/i);
      fireEvent.change(questionInput, { target: { value: 'Dirty question text' } });

      fireEvent.click(screen.getByRole('button', { name: /cancel/i }));

      const discardDialog = await screen.findByRole('dialog', { name: /discard/i });
      expect(discardDialog).toBeTruthy();
      expect(onClose).not.toHaveBeenCalled();

      // Confirm discard
      fireEvent.click(within(discardDialog).getByRole('button', { name: /discard/i }));
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('Delete Flow', () => {
    it('prompts confirmation with question text, sends DELETE with revision, and announces', async () => {
      let deleteMethod = '';
      let deleteIfMatch = '';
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
        if (init?.method === 'DELETE') {
          deleteMethod = 'DELETE';
          deleteIfMatch = (init.headers as Record<string, string>)['If-Match'] || '';
          return Promise.resolve(
            new Response(JSON.stringify({ success: true }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        return Promise.reject(new Error(`Unhandled: ${urlStr}`));
      });
      globalThis.fetch = mockFetch;

      renderFaqsPage();
      expect(await screen.findByText('What is incident response SLA?')).toBeTruthy();
      expect(listFetchCount).toBe(1);

      fireEvent.click(screen.getByRole('button', { name: /delete what is incident response/i }));

      const dialog = await screen.findByRole('dialog', { name: /delete faq/i });
      expect(dialog).toBeTruthy();
      expect(screen.getByText(/are you sure you want to delete "what is incident response sla\?"/i)).toBeTruthy();

      // Click Confirm Delete inside dialog
      fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

      await waitFor(() => {
        expect(deleteMethod).toBe('DELETE');
        expect(deleteIfMatch).toBe('"2"');
        expect(listFetchCount).toBe(2);
      });
    });

    it('handles 404 on delete by displaying message and refreshing list', async () => {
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
        if (init?.method === 'DELETE') {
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

      fireEvent.click(screen.getByRole('button', { name: /delete what is incident response/i }));
      const dialog = await screen.findByRole('dialog', { name: /delete faq/i });
      fireEvent.click(within(dialog).getByRole('button', { name: /^delete$/i }));

      expect(await screen.findByText(/this faq no longer exists/i)).toBeTruthy();
      await waitFor(() => {
        expect(listFetchCount).toBe(2);
      });
    });
  });

  describe('Reopening New FAQ', () => {
    it('reopening New after Cancel shows an empty form with no dirty state', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: [] }), { status: 200 }),
      );
      globalThis.fetch = mockFetch;

      renderFaqsPage();
      expect(await screen.findByText(/no faqs yet/i)).toBeTruthy();

      // Open New FAQ
      fireEvent.click(screen.getAllByRole('button', { name: /new faq/i })[0]!);
      expect(await screen.findByRole('dialog')).toBeTruthy();

      // Type dirty input
      fireEvent.change(screen.getByLabelText(/^question/i), { target: { value: 'Temp question' } });

      // Click Cancel
      fireEvent.click(screen.getByRole('button', { name: /cancel/i }));

      // Confirm discard
      const discardDialog = await screen.findByRole('dialog', { name: /discard/i });
      fireEvent.click(within(discardDialog).getByRole('button', { name: /discard/i }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });

      // Reopen New FAQ
      fireEvent.click(screen.getAllByRole('button', { name: /new faq/i })[0]!);
      expect(await screen.findByRole('dialog')).toBeTruthy();

      // Must be empty!
      expect((screen.getByLabelText(/^question/i) as HTMLInputElement).value).toBe('');
    });
  });
});
