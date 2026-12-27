
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from '../pages/DashboardPage.js';
import * as client from '../api/client.js';
import { ApiError } from '../api/client.js';
import { ErrorCodes } from '@site/shared';
import { AppShellContext } from '../components/layout/AppShell.js';

function renderDashboardPage() {
  return render(
    <AppShellContext.Provider value={true}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </AppShellContext.Provider>,
  );
}

describe('DashboardPage (D4, D6, D9)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading skeleton while fetching metrics', () => {
    vi.spyOn(client, 'getDashboard').mockImplementation(() => new Promise(() => {}));

    renderDashboardPage();

    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByText('Loading dashboard metrics...')).toBeTruthy();
  });

  it('renders exact metrics and recent audit events returned from the API', async () => {
    const mockDashboardData = {
      data: {
        newLeads: 12,
        leadsLast30Days: 45,
        servicesByStatus: {
          published: 7,
          draft: 3,
        },
        recentAudit: [
          {
            action: 'service.publish',
            entityType: 'Service',
            at: new Date('2026-10-14T08:00:00.000Z'),
          },
          {
            action: 'lead.status',
            entityType: 'Lead',
            at: new Date('2026-10-14T07:30:00.000Z'),
          },
        ],
      },
    };

    vi.spyOn(client, 'getDashboard').mockResolvedValue(mockDashboardData);

    renderDashboardPage();

    await waitFor(() => {
      expect(screen.getByText('12')).toBeTruthy();
      expect(screen.getByText('45')).toBeTruthy();
      expect(screen.getByText('7')).toBeTruthy();
      expect(screen.getByText('3')).toBeTruthy();
    });

    // Verify labels and links
    expect(screen.getByText('New Leads')).toBeTruthy();
    expect(screen.getByText('Leads (30 Days)')).toBeTruthy();
    expect(screen.getByText('Published Services')).toBeTruthy();
    expect(screen.getByText('Draft Services')).toBeTruthy();

    const leadsLinks = screen.getAllByRole('link', { name: /Leads/i });
    expect(leadsLinks.length).toBeGreaterThanOrEqual(2);
    expect(leadsLinks[0]?.getAttribute('href')).toBe('/leads');

    const servicesLinks = screen.getAllByRole('link', { name: /Services/i });
    expect(servicesLinks.length).toBeGreaterThanOrEqual(2);
    expect(servicesLinks[0]?.getAttribute('href')).toBe('/services');

    // Recent audit section
    expect(screen.getByText('service.publish')).toBeTruthy();
    expect(screen.getByText('on Service')).toBeTruthy();
    expect(screen.getByText('lead.status')).toBeTruthy();
    expect(screen.getByText('on Lead')).toBeTruthy();

    const auditLogLink = screen.getByRole('link', { name: /View full audit log/i });
    expect(auditLogLink.getAttribute('href')).toBe('/audit-logs');
  });

  it('renders empty recent audit activity state when list is empty', async () => {
    vi.spyOn(client, 'getDashboard').mockResolvedValue({
      data: {
        newLeads: 0,
        leadsLast30Days: 0,
        servicesByStatus: { published: 0, draft: 0 },
        recentAudit: [],
      },
    });

    renderDashboardPage();

    await waitFor(() => {
      expect(screen.getByText('No recent audit events recorded.')).toBeTruthy();
    });
  });

  it('renders error state and retries successfully', async () => {
    let callCount = 0;
    vi.spyOn(client, 'getDashboard').mockImplementation(async () => {
      callCount++;
      if (callCount === 1) {
        throw new Error('Failed to load metrics');
      }
      return {
        data: {
          newLeads: 1,
          leadsLast30Days: 1,
          servicesByStatus: { published: 1, draft: 0 },
          recentAudit: [],
        },
      };
    });

    renderDashboardPage();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(screen.getByText('Failed to load metrics')).toBeTruthy();
    });

    const retryBtn = screen.getByRole('button', { name: 'Retry' });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByText('New Leads')).toBeTruthy();
    });
  });

  it('renders 429 rate limit error with retryAfterSeconds', async () => {
    vi.spyOn(client, 'getDashboard').mockRejectedValue(
      new ApiError({
        status: 429,
        code: ErrorCodes.RATE_LIMITED,
        message: 'Rate limit exceeded',
        retryAfterSeconds: 30,
      }),
    );

    renderDashboardPage();

    await waitFor(() => {
      expect(screen.getByText('Too many requests. Try again in 30 seconds')).toBeTruthy();
    });
  });
});
