import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LeadDetailPage } from '../pages/LeadDetailPage.js';
import type { AdminLeadDetail } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Lead Detail Error Handling & Safety (ITEM G, D5, D7)', () => {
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
    message: 'Test message for errors.',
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
    revision: 1,
  };

  beforeEach(() => {
    setCachedCsrfToken('test-csrf');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('handles 428 Precondition Required on status update', async () => {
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
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (method === 'PATCH') {
        return new Response(
          JSON.stringify({
            error: {
              code: 'PRECONDITION_REQUIRED',
              message: 'If-Match header is required',
            },
          }),
          { status: 428, headers: { 'Content-Type': 'application/json' } },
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
    fireEvent.change(statusSelect, { target: { value: 'qualified' } });

    const saveBtn = screen.getByRole('button', { name: /save status/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText(/revision precondition required/i)).toBeTruthy();
    });
  });

  it('handles 404 Not Found on status update', async () => {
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
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (method === 'PATCH') {
        return new Response(
          JSON.stringify({
            error: {
              code: 'NOT_FOUND',
              message: 'Lead not found',
            },
          }),
          { status: 404, headers: { 'Content-Type': 'application/json' } },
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
    fireEvent.change(statusSelect, { target: { value: 'qualified' } });

    const saveBtn = screen.getByRole('button', { name: /save status/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText(/this lead no longer exists/i)).toBeTruthy();
    });
  });

  it('handles 429 with and without retryAfterSeconds on status update', async () => {
    let patchCount = 0;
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
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (method === 'PATCH') {
        patchCount++;
        if (patchCount === 1) {
          return new Response(
            JSON.stringify({
              error: { code: 'RATE_LIMITED', message: 'Too many requests' },
            }),
            {
              status: 429,
              headers: {
                'Content-Type': 'application/json',
                'Retry-After': '30',
              },
            },
          );
        }
        return new Response(
          JSON.stringify({
            error: { code: 'RATE_LIMITED', message: 'Too many requests' },
          }),
          {
            status: 429,
            headers: { 'Content-Type': 'application/json' },
          },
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
    fireEvent.change(statusSelect, { target: { value: 'qualified' } });

    const saveBtn = screen.getByRole('button', { name: /save status/i });

    // 1st attempt: 429 with Retry-After: 30
    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(screen.getByText(/try again in 30 seconds/i)).toBeTruthy();
    });

    // 2nd attempt: 429 without Retry-After
    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(screen.getByText(/rate limit exceeded\. please try again later/i)).toBeTruthy();
    });
  });
});
