import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import * as client from '../api/client.js';
import { ApiError } from '../api/client.js';
import { ErrorCodes } from '@site/shared';
import { mockGroups, mockServices, renderServicesPage } from './servicesMock.js';

describe('ServicesPage (D2, D3, D4, D5, D8)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(client, 'listGroups').mockResolvedValue({
      data: mockGroups,
      meta: { total: mockGroups.length },
    });
    vi.spyOn(client, 'listServices').mockResolvedValue({
      data: mockServices,
      meta: { total: mockServices.length, page: 1, limit: 20 },
    });
  });

  it('renders page header, New service link, and table with real columns and status badge', async () => {
    renderServicesPage();

    expect(screen.getByRole('heading', { name: /services/i, level: 1 })).toBeTruthy();
    const newServiceLink = screen.getByRole('link', { name: /new service/i });
    expect(newServiceLink).toBeTruthy();
    expect(newServiceLink.getAttribute('href')).toBe('/services/new');

    await waitFor(() => {
      expect(screen.getByText('Penetration Testing')).toBeTruthy();
    });

    expect(screen.getByText('Cloud Security Audit')).toBeTruthy();
    expect(screen.getByText('AI Governance Framework')).toBeTruthy();

    // Group name mapped from listGroups
    expect(screen.getAllByText('Security Assessments').length).toBeGreaterThanOrEqual(1);

    // Status displayed as text plus badge (not color only)
    const publishedBadges = screen.getAllByText('Published');
    expect(publishedBadges.length).toBeGreaterThanOrEqual(1);
    const draftBadges = screen.getAllByText('Draft');
    expect(draftBadges.length).toBeGreaterThanOrEqual(1);

    // Edit link per row
    const editLinks = screen.getAllByRole('link', { name: /^edit/i });
    expect(editLinks.length).toBe(3);
    expect(editLinks[0]?.getAttribute('href')).toBe('/services/64f1a2b3c4d5e6f7a8b9c0d1');
  });

  it('filters write to URL query string and reset page to 1', async () => {
    renderServicesPage('?page=2');

    await waitFor(() => {
      expect(screen.getByText('Penetration Testing')).toBeTruthy();
    });

    const categorySelect = screen.getByLabelText(/category/i);
    fireEvent.change(categorySelect, { target: { value: 'security' } });

    await waitFor(() => {
      expect(screen.getByTestId('current-search').textContent).toContain('category=security');
      expect(screen.getByTestId('current-search').textContent).toContain('page=1');
    });

    const statusSelect = screen.getByLabelText(/status/i);
    fireEvent.change(statusSelect, { target: { value: 'published' } });

    await waitFor(() => {
      expect(screen.getByTestId('current-search').textContent).toContain('status=published');
    });
  });

  it('debounces search input by 300ms before triggering new query', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderServicesPage();

    await waitFor(() => {
      expect(screen.getByLabelText(/search/i)).toBeTruthy();
    });

    const searchInput = screen.getByLabelText(/search/i);

    // Type rapidly
    fireEvent.change(searchInput, { target: { value: 'p' } });
    fireEvent.change(searchInput, { target: { value: 'pe' } });
    fireEvent.change(searchInput, { target: { value: 'pen' } });

    // Should not update immediately
    expect(screen.getByTestId('current-search').textContent).not.toContain('q=pen');

    // Advance 250ms -> still not updated
    vi.advanceTimersByTime(250);
    expect(screen.getByTestId('current-search').textContent).not.toContain('q=pen');

    // Advance another 100ms (total 350ms) -> updated
    vi.advanceTimersByTime(100);
    await waitFor(() => {
      expect(screen.getByTestId('current-search').textContent).toContain('q=pen');
    });

    vi.useRealTimers();
  });

  it('when group is selected, requests limit 100, computes page counter from filtered list, and shows warning if total > 100', async () => {
    const listSpy = vi.spyOn(client, 'listServices').mockResolvedValueOnce({
      data: [
        {
          id: '64f1a2b3c4d5e6f7a8b9c0d1',
          title: 'Penetration Testing',
          slug: 'penetration-testing',
          category: 'security' as const,
          group: '64f1a2b3c4d5e6f7a8b9c0d2',
          order: 1,
          status: 'published' as const,
          publishedAt: new Date('2026-01-01T00:00:00.000Z'),
          revision: 1,
        },
        {
          id: '64f1a2b3c4d5e6f7a8b9c0d4',
          title: 'AI Governance Framework',
          slug: 'ai-governance-framework',
          category: 'ai' as const,
          group: '64f1a2b3c4d5e6f7a8b9c0d5',
          order: 1,
          status: 'published' as const,
          publishedAt: new Date('2026-01-05T00:00:00.000Z'),
          revision: 2,
        },
      ],
      meta: { total: 120, page: 1, limit: 100 },
    });

    renderServicesPage('?group=64f1a2b3c4d5e6f7a8b9c0d2&page=3&limit=20');

    await waitFor(() => {
      expect(screen.getByText('Penetration Testing')).toBeTruthy();
      expect(screen.queryByText('AI Governance Framework')).toBeNull();
    });

    // Verify API called with limit 100 and page 1
    expect(listSpy).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 100, page: 1 }),
      expect.anything(),
    );

    // Warning shown because total (120) > 100
    expect(
      screen.getByText(/Total services exceed 100/i),
    ).toBeTruthy();

    // Page counter computed from filtered list (1 item in group, not 120 from API meta)
    expect(
      screen.getByText(/1 total/i),
    ).toBeTruthy();
  });

  it('renders friendly empty state when no services match filters', async () => {
    vi.spyOn(client, 'listServices').mockResolvedValueOnce({
      data: [],
      meta: { total: 0, page: 1, limit: 20 },
    });

    renderServicesPage('?q=nonexistent');

    await waitFor(() => {
      expect(screen.getByText(/no services found/i)).toBeTruthy();
    });
  });

  it('renders error state and retries on failure', async () => {
    vi.spyOn(client, 'listServices')
      .mockRejectedValueOnce(
        new ApiError({
          status: 500,
          code: ErrorCodes.INTERNAL,
          message: 'Database query failed',
        }),
      )
      .mockResolvedValueOnce({
        data: mockServices,
        meta: { total: 3, page: 1, limit: 20 },
      });

    renderServicesPage();

    await waitFor(() => {
      expect(screen.getByText(/database query failed/i)).toBeTruthy();
    });

    const retryButton = screen.getByRole('button', { name: /retry/i });
    fireEvent.click(retryButton);

    await waitFor(() => {
      expect(screen.getByText('Penetration Testing')).toBeTruthy();
    });
  });
});
