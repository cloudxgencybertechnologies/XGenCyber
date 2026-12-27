import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LeadDetailPage } from '../pages/LeadDetailPage.js';
import type { AdminLeadDetail } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Lead Status Change & Concurrency (ITEM E, D5)', () => {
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
    notes: [],
    source: {
      page: '/services/cloud-security-pentest',
    },
    expiresAt: new Date('2027-04-15T12:00:00.000Z'),
    createdAt: new Date('2026-10-15T12:00:00.000Z'),
    updatedAt: new Date('2026-10-15T12:00:00.000Z'),
    revision: 2,
  };

  beforeEach(() => {
    setCachedCsrfToken('test-csrf');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('updates lead status with quoted If-Match header and updates revision', async () => {
    let patchHeaders: HeadersInit | undefined;
    let patchBody = '';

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
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json', ETag: '"2"' } },
        );
      }
      if (method === 'PATCH') {
        patchHeaders = init?.headers;
        patchBody = String(init?.body);
        return new Response(
          JSON.stringify({
            data: {
              ...mockLeadDetail,
              status: 'contacted',
              revision: 3,
              createdAt: mockLeadDetail.createdAt.toISOString(),
              updatedAt: new Date().toISOString(),
              expiresAt: mockLeadDetail.expiresAt.toISOString(),
              consent: {
                ...mockLeadDetail.consent,
                at: mockLeadDetail.consent.at.toISOString(),
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json', ETag: '"3"' } },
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
      expect(screen.getByRole('heading', { level: 1, name: 'Alice Smith' })).toBeTruthy();
    });

    // Select new status
    const statusSelect = screen.getByLabelText(/change status/i);
    fireEvent.change(statusSelect, { target: { value: 'contacted' } });

    // Save status
    const saveBtn = screen.getByRole('button', { name: /save status/i });
    expect(saveBtn.hasAttribute('disabled')).toBe(false);
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect((patchHeaders as Record<string, string>)['If-Match']).toBe('"2"');
      expect(JSON.parse(patchBody)).toEqual({ status: 'contacted' });
      expect(screen.getByText(/revision: 3/i)).toBeTruthy();
    });
  });

  it('handles 409 Conflict: preserves edits, offers Reload latest and Keep editing', async () => {
    let getCallCount = 0;
    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const method = init?.method || 'GET';
      if (method === 'GET') {
        getCallCount++;
        const currentRev = getCallCount === 1 ? 2 : 4;
        const currentStat = getCallCount === 1 ? 'new' : 'qualified';
        return new Response(
          JSON.stringify({
            data: {
              ...mockLeadDetail,
              status: currentStat,
              revision: currentRev,
              createdAt: mockLeadDetail.createdAt.toISOString(),
              updatedAt: mockLeadDetail.updatedAt.toISOString(),
              expiresAt: mockLeadDetail.expiresAt.toISOString(),
              consent: {
                ...mockLeadDetail.consent,
                at: mockLeadDetail.consent.at.toISOString(),
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json', ETag: `"${currentRev}"` } },
        );
      }
      if (method === 'PATCH') {
        return new Response(
          JSON.stringify({
            error: {
              code: 'CONFLICT',
              message: 'Document revision mismatch',
            },
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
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
      expect(screen.getByRole('heading', { level: 1, name: 'Alice Smith' })).toBeTruthy();
    });

    const statusSelect = screen.getByLabelText(/change status/i);
    fireEvent.change(statusSelect, { target: { value: 'spam' } });

    const saveBtn = screen.getByRole('button', { name: /save status/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText(/this lead was changed by someone else/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /reload latest/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /keep editing/i })).toBeTruthy();
    });

    // Test Keep editing
    const keepBtn = screen.getByRole('button', { name: /keep editing/i });
    fireEvent.click(keepBtn);

    // Conflict alert dismissed, but selected value preserved
    expect(screen.queryByText(/this lead was changed by someone else/i)).toBeNull();
    expect((statusSelect as HTMLSelectElement).value).toBe('spam');

    // Trigger conflict again
    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(screen.getByText(/this lead was changed by someone else/i)).toBeTruthy();
    });

    // Click Reload latest -> since dirty, confirms reload
    const reloadBtn = screen.getByRole('button', { name: /reload latest/i });
    fireEvent.click(reloadBtn);

    await waitFor(() => {
      expect(screen.getByText(/discard your pending changes/i)).toBeTruthy();
    });

    // Confirm reload
    const confirmReloadBtn = screen.getByRole('button', { name: /confirm reload/i });
    fireEvent.click(confirmReloadBtn);

    await waitFor(() => {
      expect(screen.getByText(/revision: 4/i)).toBeTruthy();
      expect((screen.getByLabelText(/change status/i) as HTMLSelectElement).value).toBe('qualified');
    });
  });
});
