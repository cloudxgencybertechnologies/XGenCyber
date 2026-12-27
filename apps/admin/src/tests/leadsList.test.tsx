import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LeadsPage } from '../pages/LeadsPage.js';
import { setCachedCsrfToken } from '../api/client.js';
import { mockLeads } from './leadsTestHelpers.js';

describe('LeadsPage & List View (ITEM C, D2, D3)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setCachedCsrfToken('test-csrf');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('renders table with columns, caption, and lead rows', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          data: mockLeads.map((l) => ({
            ...l,
            createdAt: l.createdAt.toISOString(),
          })),
          meta: { total: 2, page: 1, limit: 20 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter initialEntries={['/leads']}>
        <Routes>
          <Route path="/leads" element={<LeadsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText(/loading leads/i)).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText('Alice Smith')).toBeTruthy();
      expect(screen.getByText('Bob Jones')).toBeTruthy();
    });

    // Check table semantics
    const table = screen.getByRole('table');
    expect(table).toBeTruthy();
    expect(screen.getByText(/inbound leads and inquiries/i)).toBeTruthy();

    // Check columns
    expect(screen.getByRole('columnheader', { name: /name/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /email/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /category/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /status/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /notes/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /received/i })).toBeTruthy();

    // Check serviceTitleSnapshot and noteCount rendered
    expect(screen.getByText('Pentest Service')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();

    // Check status values and badges
    expect(screen.getAllByText('new').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('qualified').length).toBeGreaterThanOrEqual(1);

    // Check links to detail
    const detailLinks = screen.getAllByRole('link', { name: /view detail/i });
    expect(detailLinks.length).toBe(2);
    expect(detailLinks[0]?.getAttribute('href')).toBe('/leads/64f1a2b3c4d5e6f7a8b9c0d1');
  });

  it('displays "No leads yet" when inbox is empty without filters', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          data: [],
          meta: { total: 0, page: 1, limit: 20 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter initialEntries={['/leads']}>
        <Routes>
          <Route path="/leads" element={<LeadsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/no leads yet/i)).toBeTruthy();
    });
  });

  it('displays "No leads match these filters" when filters return empty', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          data: [],
          meta: { total: 0, page: 1, limit: 20 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter initialEntries={['/leads?status=spam']}>
        <Routes>
          <Route path="/leads" element={<LeadsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/no leads match these filters/i)).toBeTruthy();
    });
  });

  it('handles pagination controls correctly', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          data: mockLeads.map((l) => ({
            ...l,
            createdAt: l.createdAt.toISOString(),
          })),
          meta: { total: 45, page: 1, limit: 20 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter initialEntries={['/leads']}>
        <Routes>
          <Route path="/leads" element={<LeadsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/page 1 of 3/i)).toBeTruthy();
    });

    const nextBtn = screen.getByRole('button', { name: /next page/i });
    const prevBtn = screen.getByRole('button', { name: /previous page/i });
    expect(prevBtn.hasAttribute('disabled')).toBe(true);
    expect(nextBtn.hasAttribute('disabled')).toBe(false);

    fireEvent.click(nextBtn);

    await waitFor(() => {
      expect(screen.getByText(/page 2 of 3/i)).toBeTruthy();
    });
  });

  it('renders error state and retry for 429 with countdown', async () => {
    let callCount = 0;
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'RATE_LIMITED',
              message: 'Rate limit exceeded',
            },
          }),
          {
            status: 429,
            headers: {
              'Content-Type': 'application/json',
              'Retry-After': '15',
            },
          },
        );
      }
      return new Response(
        JSON.stringify({
          data: [],
          meta: { total: 0, page: 1, limit: 20 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter initialEntries={['/leads']}>
        <Routes>
          <Route path="/leads" element={<LeadsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/try again in 15 seconds/i)).toBeTruthy();
    });

    const retryBtn = screen.getByRole('button', { name: /retry/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.getByText(/no leads yet/i)).toBeTruthy();
    });
  });
});
