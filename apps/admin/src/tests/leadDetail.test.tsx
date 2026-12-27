import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { LeadDetailPage } from '../pages/LeadDetailPage.js';
import type { AdminLeadDetail } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('LeadDetailPage (ITEM D, D2, D4)', () => {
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
    message: '<script>alert("xss")</script>\nLine 2 inquiry details.',
    consent: {
      accepted: true,
      at: new Date('2026-10-15T12:00:00.000Z'),
      policyVersion: 'v1.2',
    },
    status: 'new',
    notes: [
      {
        authorId: '64f1a2b3c4d5e6f7a8b9c0aa',
        text: 'Initial outreach logged.',
        at: new Date('2026-10-15T12:30:00.000Z'),
      },
    ],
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

  it('renders Not found state when lead ID is not a valid ObjectId', async () => {
    render(
      <MemoryRouter initialEntries={['/leads/not-valid-id']}>
        <Routes>
          <Route path="/leads/:id" element={<LeadDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText(/invalid lead id/i)).toBeTruthy();
    const backLink = screen.getByRole('link', { name: /back to leads/i });
    expect(backLink).toBeTruthy();
    expect(backLink.getAttribute('href')).toBe('/leads');
  });

  it('renders Not found state when API returns 404', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: 'NOT_FOUND',
            message: 'Lead not found',
          },
        }),
        { status: 404, headers: { 'Content-Type': 'application/json' } },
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
      expect(screen.getByText(/this lead no longer exists/i)).toBeTruthy();
    });
    const backLink = screen.getByRole('link', { name: /back to leads/i });
    expect(backLink).toBeTruthy();
  });

  it('renders all lead detail fields as safe plain text', async () => {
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
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            ETag: '"2"',
          },
        },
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
      expect(screen.getByRole('heading', { level: 1, name: 'Alice Smith' })).toBeTruthy();
    });

    // Check contact and inquiry details
    expect(screen.getByText('alice@example.com')).toBeTruthy();
    expect(screen.getByText('Alpha Corp')).toBeTruthy();
    expect(screen.getByText('+1 555-0100')).toBeTruthy();
    expect(screen.getByText('Cloud Security Pentest')).toBeTruthy();
    expect(screen.getByText('/services/cloud-security-pentest')).toBeTruthy();
    expect(screen.getByText(/policy v1.2/i)).toBeTruthy();

    // Check message is displayed literally without script execution
    const messageEl = screen.getByText(/<script>alert\("xss"\)<\/script>/i);
    expect(messageEl).toBeTruthy();
    expect(messageEl.tagName.toLowerCase()).not.toBe('script');
    expect(document.querySelector('script')).toBeNull();
  });

  it('preserves list URL search filters from location state in Back to leads link', async () => {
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
            notes: [],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/leads/64f1a2b3c4d5e6f7a8b9c0d1',
            state: { from: 'status=new&page=2' },
          },
        ]}
      >
        <Routes>
          <Route path="/leads/:id" element={<LeadDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Alice Smith' })).toBeTruthy();
    });

    const backLink = screen.getByRole('link', { name: /back to leads/i });
    expect(backLink.getAttribute('href')).toBe('/leads?status=new&page=2');
  });
});
