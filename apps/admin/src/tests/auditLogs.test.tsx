
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuditLogsPage } from '../pages/AuditLogsPage.js';
import * as client from '../api/client.js';
import { ApiError } from '../api/client.js';
import { ErrorCodes } from '@site/shared';

const mockLogs = [
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    action: 'lead.status',
    entityType: 'Lead',
    entityId: '64f1a2b3c4d5e6f7a8b9c0d2',
    actor: '64f1a2b3c4d5e6f7a8b9c0d0',
    changes: [
      {
        field: 'status',
        from: 'new',
        to: 'contacted',
      },
    ],
    at: new Date('2026-10-14T11:00:00.000Z'),
  },
  {
    id: '64f1a2b3c4d5e6f7a8b9c0d3',
    action: 'admin.unlock',
    entityType: 'User',
    entityId: '64f1a2b3c4d5e6f7a8b9c0d4',
    actor: null,
    changes: [],
    at: new Date('2026-10-14T10:15:00.000Z'),
  },
];

function LocationTracker() {
  const location = useLocation();
  return <div data-testid="current-search">{location.search}</div>;
}

function renderAuditLogsPage(initialSearch = '') {
  return render(
    <MemoryRouter initialEntries={[`/audit-logs${initialSearch}`]}>
      <Routes>
        <Route
          path="/audit-logs"
          element={
            <>
              <LocationTracker />
              <AuditLogsPage />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AuditLogsPage (D5, D6, D9)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders table with columns, accessible caption, th scope, and local dates with ISO titles', async () => {
    vi.spyOn(client, 'listAuditLogs').mockResolvedValue({
      data: mockLogs,
      meta: {
        total: 2,
        page: 1,
        limit: 20,
      },
    });

    renderAuditLogsPage();

    await waitFor(() => {
      expect(screen.getByText('lead.status')).toBeTruthy();
      expect(screen.getByText('admin.unlock')).toBeTruthy();
    });

    // Check table accessibility
    const table = screen.getByRole('table');
    expect(table).toBeTruthy();

    const caption = screen.getByText('Audit Log Records');
    expect(caption).toBeTruthy();
    expect(caption.tagName.toLowerCase()).toBe('caption');

    const headers = screen.getAllByRole('columnheader');
    expect(headers).toHaveLength(5);
    headers.forEach((h) => {
      expect(h.getAttribute('scope')).toBe('col');
    });

    // Actor text
    expect(screen.getByText('64f1a2b3c4d5e6f7a8b9c0d0')).toBeTruthy();
    expect(screen.getByText('System')).toBeTruthy(); // actor === null renders 'System'

    // Entity text
    expect(screen.getByText('Lead (64f1a2b3c4d5e6f7a8b9c0d2)')).toBeTruthy();
    expect(screen.getByText('User (64f1a2b3c4d5e6f7a8b9c0d4)')).toBeTruthy();

    // Summary text
    expect(screen.getByText(/status: new → contacted/)).toBeTruthy();
    expect(screen.getByText('—')).toBeTruthy();

    // Time ISO title
    const times = screen.getAllByTitle('2026-10-14T11:00:00.000Z');
    expect(times.length).toBeGreaterThanOrEqual(1);
    expect(times[0]?.getAttribute('dateTime')).toBe('2026-10-14T11:00:00.000Z');
  });

  it('filters write to the URL query string and reset page to 1', async () => {
    const listSpy = vi.spyOn(client, 'listAuditLogs').mockResolvedValue({
      data: mockLogs,
      meta: { total: 2, page: 1, limit: 20 },
    });

    renderAuditLogsPage('?page=2');

    await waitFor(() => {
      expect(screen.getByText('lead.status')).toBeTruthy();
    });

    // Change entityType dropdown
    const select = screen.getByLabelText('Entity Type');
    fireEvent.change(select, { target: { value: 'Service' } });

    await waitFor(() => {
      const search = screen.getByTestId('current-search').textContent;
      expect(search).toContain('entityType=Service');
      expect(search).toContain('page=1'); // Reset to page 1
    });

    // Change actor text field
    const actorInput = screen.getByLabelText('Actor ID');
    fireEvent.change(actorInput, { target: { value: '64f1a2b3c4d5e6f7a8b9c0d0' } });

    await waitFor(() => {
      const search = screen.getByTestId('current-search').textContent;
      expect(search).toContain('actor=64f1a2b3c4d5e6f7a8b9c0d0');
      expect(search).toContain('page=1');
    });

    expect(listSpy).toHaveBeenCalled();
  });

  it('handles pagination controls and boundaries correctly', async () => {
    vi.spyOn(client, 'listAuditLogs').mockResolvedValue({
      data: mockLogs,
      meta: { total: 45, page: 1, limit: 20 },
    });

    renderAuditLogsPage('?page=1&limit=20');

    await waitFor(() => {
      expect(screen.getByText('Page 1 of 3 (45 total)')).toBeTruthy();
    });

    const prevBtn = screen.getByRole('button', { name: 'Previous page' });
    const nextBtn = screen.getByRole('button', { name: 'Next page' });

    // On page 1: Previous is disabled, Next is enabled
    expect(prevBtn.hasAttribute('disabled')).toBe(true);
    expect(nextBtn.hasAttribute('disabled')).toBe(false);

    // Click Next
    fireEvent.click(nextBtn);

    await waitFor(() => {
      expect(screen.getByTestId('current-search').textContent).toContain('page=2');
    });
  });

  it('disables Next button on the last page', async () => {
    vi.spyOn(client, 'listAuditLogs').mockResolvedValue({
      data: mockLogs,
      meta: { total: 45, page: 3, limit: 20 },
    });

    renderAuditLogsPage('?page=3&limit=20');

    await waitFor(() => {
      expect(screen.getByText('Page 3 of 3 (45 total)')).toBeTruthy();
    });

    const prevBtn = screen.getByRole('button', { name: 'Previous page' });
    const nextBtn = screen.getByRole('button', { name: 'Next page' });

    expect(prevBtn.hasAttribute('disabled')).toBe(false);
    expect(nextBtn.hasAttribute('disabled')).toBe(true);
  });

  it('renders empty state when no records match filters', async () => {
    vi.spyOn(client, 'listAuditLogs').mockResolvedValue({
      data: [],
      meta: { total: 0, page: 1, limit: 20 },
    });

    renderAuditLogsPage('?entityType=Unknown');

    await waitFor(() => {
      expect(
        screen.getByText('No audit log entries found matching your criteria.'),
      ).toBeTruthy();
    });
  });

  it('renders error state and retry for 429 rate limit error', async () => {
    let callCount = 0;
    vi.spyOn(client, 'listAuditLogs').mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        throw new ApiError({
          status: 429,
          code: ErrorCodes.RATE_LIMITED,
          message: 'Too many requests',
          retryAfterSeconds: 60,
        });
      }
      return { data: mockLogs, meta: { total: 2, page: 1, limit: 20 } };
    });

    renderAuditLogsPage();

    await waitFor(() => {
      expect(screen.getByText('Too many requests. Try again in 60 seconds')).toBeTruthy();
    });

    // Click Retry
    const retryBtn = screen.getByRole('button', { name: 'Retry' });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.getByText('lead.status')).toBeTruthy();
    });
  });

  it('allows resetting all active filters', async () => {
    vi.spyOn(client, 'listAuditLogs').mockResolvedValue({
      data: mockLogs,
      meta: { total: 2, page: 1, limit: 20 },
    });

    renderAuditLogsPage('?entityType=Lead&actor=64f1a2b3c4d5e6f7a8b9c0d0&page=2');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Reset Filters' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset Filters' }));

    await waitFor(() => {
      expect(screen.getByTestId('current-search').textContent).toBe('');
    });
  });

  it('shows actor id as short 8-character plain-text label with full id in visually hidden text (ITEM E)', async () => {
    vi.spyOn(client, 'listAuditLogs').mockResolvedValue({
      data: [
        {
          id: '64f1a2b3c4d5e6f7a8b9c0d1',
          action: 'lead.status',
          entityType: 'Lead',
          entityId: '64f1a2b3c4d5e6f7a8b9c0d2',
          actor: '64f1a2b3c4d5e6f7a8b9c0d0',
          changes: [],
          at: new Date('2026-10-14T11:00:00.000Z'),
        },
      ],
      meta: { total: 1, page: 1, limit: 20 },
    });

    renderAuditLogsPage();

    await waitFor(() => {
      const visibleShortId = screen.getByText('64f1a2b3');
      expect(visibleShortId).toBeTruthy();
      expect(visibleShortId.getAttribute('aria-hidden')).toBe('true');

      const fullId = screen.getByText('64f1a2b3c4d5e6f7a8b9c0d0');
      expect(fullId).toBeTruthy();
      expect(fullId.classList.contains('sr-only')).toBe(true);
    });
  });
});
