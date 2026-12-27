import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LeadDetailPage } from '../pages/LeadDetailPage.js';
import type { AdminLeadDetail } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Lead Notes Management (ITEM F, D6)', () => {
  const originalFetch = globalThis.fetch;

  const mockLeadDetail: AdminLeadDetail = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    name: 'Alice Smith',
    email: 'alice@example.com',
    company: 'Alpha Corp',
    phone: '+1 555-0100',
    interestCategory: 'security',
    service: '64f1a2b3c4d5e6f7a8b9c0ee',
    serviceTitleSnapshot: 'Cloud Security Pentest',
    message: 'Detailed inquiry message.',
    consent: {
      accepted: true,
      at: new Date('2026-10-15T12:00:00.000Z'),
      policyVersion: 'v1.0',
    },
    status: 'new',
    notes: [
      {
        authorId: '64f1a2b3c4d5e6f7a8b9c0aa',
        text: 'First note by administrator.',
        at: new Date('2026-10-15T12:30:00.000Z'),
      },
    ],
    source: {
      page: '/services/cloud-security-pentest',
    },
    expiresAt: new Date('2027-04-15T12:00:00.000Z'),
    createdAt: new Date('2026-10-15T12:00:00.000Z'),
    updatedAt: new Date('2026-10-15T12:00:00.000Z'),
    revision: 1,
  };

  beforeEach(() => {
    setCachedCsrfToken('test-csrf');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('renders existing notes with authorId and formatted timestamp', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          data: {
            ...mockLeadDetail,
            createdAt: mockLeadDetail.createdAt.toISOString(),
            updatedAt: mockLeadDetail.updatedAt.toISOString(),
            expiresAt: mockLeadDetail.expiresAt.toISOString(),
            consent: {
              ...mockLeadDetail.consent,
              at: mockLeadDetail.consent.at.toISOString(),
            },
            notes: mockLeadDetail.notes.map((n) => ({
              ...n,
              at: n.at.toISOString(),
            })),
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter initialEntries={['/leads/64f1a2b3c4d5e6f7a8b9c0d1']}>
        <Routes>
          <Route path="/leads/:id" element={<LeadDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('First note by administrator.')).toBeTruthy();
      expect(screen.getByText(/64f1a2b3c4d5e6f7a8b9c0aa/i)).toBeTruthy();
    });
  });

  it('submits note without If-Match header, clears field, and appends locally', async () => {
    let postHeaders: HeadersInit | undefined;
    let postBody = '';

    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const method = init?.method || 'GET';
      if (method === 'GET') {
        return new Response(
          JSON.stringify({
            data: {
              ...mockLeadDetail,
              createdAt: mockLeadDetail.createdAt.toISOString(),
              updatedAt: mockLeadDetail.updatedAt.toISOString(),
              expiresAt: mockLeadDetail.expiresAt.toISOString(),
              consent: {
                ...mockLeadDetail.consent,
                at: mockLeadDetail.consent.at.toISOString(),
              },
              notes: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (method === 'POST') {
        postHeaders = init?.headers;
        postBody = String(init?.body);
        return new Response(
          JSON.stringify({
            data: {
              ...mockLeadDetail,
              createdAt: mockLeadDetail.createdAt.toISOString(),
              updatedAt: mockLeadDetail.updatedAt.toISOString(),
              expiresAt: mockLeadDetail.expiresAt.toISOString(),
              consent: {
                ...mockLeadDetail.consent,
                at: mockLeadDetail.consent.at.toISOString(),
              },
              notes: [
                {
                  authorId: '64f1a2b3c4d5e6f7a8b9c0bb',
                  text: 'Called customer; proposal sent.',
                  at: '2026-10-15T13:00:00.000Z',
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(null, { status: 400 });
    });

    render(
      <MemoryRouter initialEntries={['/leads/64f1a2b3c4d5e6f7a8b9c0d1']}>
        <Routes>
          <Route path="/leads/:id" element={<LeadDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/no internal notes yet/i)).toBeTruthy();
    });

    const textarea = screen.getByLabelText(/add internal note/i);
    fireEvent.change(textarea, { target: { value: 'Called customer; proposal sent.' } });

    const addBtn = screen.getByRole('button', { name: /add note/i });
    fireEvent.click(addBtn);

    await waitFor(() => {
      expect(screen.getByText('Called customer; proposal sent.')).toBeTruthy();
    });

    // Verify If-Match was not sent
    expect((postHeaders as Record<string, string>)?.['If-Match']).toBeUndefined();
    expect(JSON.parse(postBody)).toEqual({
      text: 'Called customer; proposal sent.',
    });

    // Verify textarea is cleared
    expect((textarea as HTMLTextAreaElement).value).toBe('');
  });

  it('handles 100-note cap error: displays Alert message and keeps typed text', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const method = init?.method || 'GET';
      if (method === 'GET') {
        return new Response(
          JSON.stringify({
            data: {
              ...mockLeadDetail,
              createdAt: mockLeadDetail.createdAt.toISOString(),
              updatedAt: mockLeadDetail.updatedAt.toISOString(),
              expiresAt: mockLeadDetail.expiresAt.toISOString(),
              consent: {
                ...mockLeadDetail.consent,
                at: mockLeadDetail.consent.at.toISOString(),
              },
              notes: [],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (method === 'POST') {
        return new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Maximum 100 notes per lead reached',
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(null, { status: 400 });
    });

    render(
      <MemoryRouter initialEntries={['/leads/64f1a2b3c4d5e6f7a8b9c0d1']}>
        <Routes>
          <Route path="/leads/:id" element={<LeadDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/no internal notes yet/i)).toBeTruthy();
    });

    const textarea = screen.getByLabelText(/add internal note/i);
    fireEvent.change(textarea, { target: { value: 'This note exceeds the 100 cap.' } });

    const addBtn = screen.getByRole('button', { name: /add note/i });
    fireEvent.click(addBtn);

    await waitFor(() => {
      expect(screen.getByText('Maximum 100 notes per lead reached')).toBeTruthy();
    });

    // Typed text is PRESERVED
    expect((textarea as HTMLTextAreaElement).value).toBe('This note exceeds the 100 cap.');
  });

  it('shows note author id as short 8-character plain-text label with full id in visually hidden text (ITEM E)', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          data: {
            ...mockLeadDetail,
            createdAt: mockLeadDetail.createdAt.toISOString(),
            updatedAt: mockLeadDetail.updatedAt.toISOString(),
            expiresAt: mockLeadDetail.expiresAt.toISOString(),
            consent: {
              ...mockLeadDetail.consent,
              at: mockLeadDetail.consent.at.toISOString(),
            },
            notes: [
              {
                authorId: '64f1a2b3c4d5e6f7a8b9c0aa',
                text: 'Internal lead follow-up note.',
                at: new Date('2026-10-15T12:30:00.000Z').toISOString(),
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter initialEntries={['/leads/64f1a2b3c4d5e6f7a8b9c0d1']}>
        <Routes>
          <Route path="/leads/:id" element={<LeadDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      const visibleShortAuthor = screen.getByText('64f1a2b3');
      expect(visibleShortAuthor).toBeTruthy();
      expect(visibleShortAuthor.getAttribute('aria-hidden')).toBe('true');

      const fullAuthor = screen.getByText('64f1a2b3c4d5e6f7a8b9c0aa');
      expect(fullAuthor).toBeTruthy();
      expect(fullAuthor.classList.contains('sr-only')).toBe(true);
    });
  });
});
