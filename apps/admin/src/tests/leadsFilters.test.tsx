import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LeadsPage } from '../pages/LeadsPage.js';
import { setCachedCsrfToken } from '../api/client.js';

describe('LeadsPage Filtering & Date Queries (ITEM C, D2, D3)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setCachedCsrfToken('test-csrf');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('filters write to URL and request, and resetting filter resets page to 1', async () => {
    let capturedUrl = '';
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      capturedUrl = url;
      return new Response(
        JSON.stringify({
          data: [],
          meta: { total: 0, page: 1, limit: 20 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter initialEntries={['/leads?page=3']}>
        <Routes>
          <Route path="/leads" element={<LeadsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(capturedUrl).toContain('page=3');
    });

    // Change status filter
    const statusSelect = screen.getByLabelText(/filter by status/i);
    fireEvent.change(statusSelect, { target: { value: 'contacted' } });

    await waitFor(() => {
      expect(capturedUrl).toContain('status=contacted');
      expect(capturedUrl).toContain('page=1');
    });
  });

  it('makes "to" date filter inclusive of the end of the day in query to API', async () => {
    let capturedUrl = '';
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      capturedUrl = url;
      return new Response(
        JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 20 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter initialEntries={['/leads?to=2026-10-17']}>
        <Routes>
          <Route path="/leads" element={<LeadsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const expectedIso = new Date(2026, 9, 17, 23, 59, 59, 999).toISOString();
    await waitFor(() => {
      expect(capturedUrl).toContain(`to=${encodeURIComponent(expectedIso)}`);
    });
  });

  it('builds the end of chosen day in browser local time as an ISO string for list and export queries (ITEM D)', async () => {
    // Construct local end of day for 2026-10-15: 23:59:59.999 in browser local time
    const expectedLocalEndOfDay = new Date(2026, 9, 15, 23, 59, 59, 999);
    const expectedIso = expectedLocalEndOfDay.toISOString();
    const encodedExpected = encodeURIComponent(expectedIso);

    let listUrl = '';
    let exportUrl = '';
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/export.csv')) {
        exportUrl = url;
        return new Response(new Blob(['id,name\n'], { type: 'text/csv' }), {
          status: 200,
          headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="leads.csv"' },
        });
      }
      listUrl = url;
      return new Response(
        JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 20 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    globalThis.URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-url');
    globalThis.URL.revokeObjectURL = vi.fn();

    render(
      <MemoryRouter initialEntries={['/leads?to=2026-10-15']}>
        <Routes>
          <Route path="/leads" element={<LeadsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(listUrl).toContain(`to=${encodedExpected}`);
    });

    const exportBtn = screen.getByRole('button', { name: /export csv/i });
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(exportUrl).toContain(`to=${encodedExpected}`);
    });
  });
});
