import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { FaqsPage } from '../pages/FaqsPage.js';
import type { Faq } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('FAQ Management End-to-End Flow (ITEM H, D10)', () => {
  const originalFetch = globalThis.fetch;

  let faqsState: Faq[] = [];

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
    faqsState = [
      {
        id: '64f1a2b3c4d5e6f7a8b9c0d1',
        question: 'What is cloud security assessment?',
        answer: 'We evaluate AWS, GCP, and Azure posture.',
        scope: 'home',
        order: 1,
        status: 'draft',
        revision: 0,
      },
    ];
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

  it('completes the full lifecycle: view -> create -> update scope -> delete with announcements', async () => {
    let capturedCreateBody: Record<string, unknown> | null = null;
    let capturedPatchBody: Record<string, unknown> | null = null;
    let capturedIfMatch = '';
    let capturedDeleteIfMatch = '';

    const mockFetch = vi.fn().mockImplementation((url: string | URL, init?: RequestInit) => {
      const urlStr = String(url);
      const method = init?.method || 'GET';

      // GET /api/v1/admin/faqs
      if (urlStr.includes('/api/v1/admin/faqs') && method === 'GET') {
        const urlObj = new URL(urlStr, 'http://localhost');
        const filterScope = urlObj.searchParams.get('scope');
        const filtered = filterScope
          ? faqsState.filter((f) => f.scope === filterScope)
          : faqsState;
        return Promise.resolve(
          new Response(JSON.stringify({ data: filtered }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      // POST /api/v1/admin/faqs
      if (urlStr.includes('/api/v1/admin/faqs') && method === 'POST') {
        capturedCreateBody = JSON.parse(String(init?.body));
        const newFaq: Faq = {
          id: '64f1a2b3c4d5e6f7a8b9c0d2',
          question: String(capturedCreateBody?.question),
          answer: String(capturedCreateBody?.answer),
          scope: capturedCreateBody?.scope as 'home',
          order: Number(capturedCreateBody?.order) || 0,
          status: capturedCreateBody?.status as 'published',
          revision: 0,
        };
        faqsState.push(newFaq);
        return Promise.resolve(
          new Response(JSON.stringify({ data: newFaq }), {
            status: 201,
            headers: { 'Content-Type': 'application/json', ETag: '"0"' },
          }),
        );
      }

      // PATCH /api/v1/admin/faqs/:id
      if (urlStr.includes('/api/v1/admin/faqs/') && method === 'PATCH') {
        capturedPatchBody = JSON.parse(String(init?.body));
        const headers = init?.headers as Record<string, string>;
        capturedIfMatch = headers['If-Match'] || '';

        const id = urlStr.split('/').pop()!;
        const index = faqsState.findIndex((f) => f.id === id);
        if (index >= 0) {
          faqsState[index] = {
            ...faqsState[index]!,
            ...capturedPatchBody,
            revision: faqsState[index]!.revision + 1,
          };
          return Promise.resolve(
            new Response(JSON.stringify({ data: faqsState[index] }), {
              status: 200,
              headers: { 'Content-Type': 'application/json', ETag: `"${faqsState[index]!.revision}"` },
            }),
          );
        }
      }

      // DELETE /api/v1/admin/faqs/:id
      if (urlStr.includes('/api/v1/admin/faqs/') && method === 'DELETE') {
        const headers = init?.headers as Record<string, string>;
        capturedDeleteIfMatch = headers['If-Match'] || '';
        const id = urlStr.split('/').pop()!;
        faqsState = faqsState.filter((f) => f.id !== id);
        return Promise.resolve(
          new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      return Promise.reject(new Error(`Unhandled: ${method} ${urlStr}`));
    });

    globalThis.fetch = mockFetch;

    renderFaqsPage();

    // 1. Initial table view
    expect(await screen.findByText('What is cloud security assessment?')).toBeTruthy();
    expect(screen.getByText('Draft')).toBeTruthy();

    // 2. Create New FAQ
    fireEvent.click(screen.getByRole('button', { name: /new faq/i }));
    const modal1 = await screen.findByRole('dialog');
    expect(modal1).toBeTruthy();

    fireEvent.change(within(modal1).getByLabelText(/^question/i), {
      target: { value: 'How does penetration testing work?' },
    });
    fireEvent.change(within(modal1).getByLabelText(/^answer/i), {
      target: { value: 'We follow OSSTMM and OWASP methodologies to identify exposures.' },
    });
    fireEvent.change(within(modal1).getByLabelText(/^scope$/i), { target: { value: 'company' } });
    fireEvent.change(within(modal1).getByLabelText(/^status$/i), { target: { value: 'published' } });

    fireEvent.click(within(modal1).getByRole('button', { name: /create faq/i }));

    // Assert create payload
    await waitFor(() => {
      expect(capturedCreateBody).toEqual({
        question: 'How does penetration testing work?',
        answer: 'We follow OSSTMM and OWASP methodologies to identify exposures.',
        scope: 'company',
        order: 0,
        status: 'published',
      });
    });

    // 3. Newly created item appears in list
    expect(await screen.findByText('How does penetration testing work?')).toBeTruthy();
    expect(screen.getByText('Published')).toBeTruthy();

    // 4. Edit FAQ and change scope
    fireEvent.click(
      screen.getByRole('button', { name: /edit how does penetration testing/i }),
    );
    const modal2 = await screen.findByRole('dialog');
    expect(modal2).toBeTruthy();

    // Change scope from company to contact
    fireEvent.change(within(modal2).getByLabelText(/^scope$/i), { target: { value: 'contact' } });
    fireEvent.click(within(modal2).getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(capturedIfMatch).toBe('"0"');
      expect(capturedPatchBody?.scope).toBe('contact');
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // 5. Delete FAQ (table now holds updated revision 1)
    expect(await screen.findByText('How does penetration testing work?')).toBeTruthy();
    expect(await screen.findByText('contact')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: /delete how does penetration testing/i }),
    );

    const deleteDialog = await screen.findByRole('dialog', { name: /delete faq/i });
    expect(deleteDialog).toBeTruthy();

    fireEvent.click(within(deleteDialog).getByRole('button', { name: /^delete$/i }));

    await waitFor(() => {
      expect(capturedDeleteIfMatch).toBe('"1"');
      expect(screen.queryByText('How does penetration testing work?')).toBeNull();
    });
  });
});
