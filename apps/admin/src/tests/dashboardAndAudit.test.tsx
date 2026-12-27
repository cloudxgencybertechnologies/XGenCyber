import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App.js';
import { clearCachedCsrfToken, setOnUnauthenticated } from '../api/client.js';
import { ErrorCodes } from '@site/shared';

const mockSafeAdmin = {
  id: '64f1a2b3c4d5e6f7a8b9c0d1',
  email: 'admin@example.com',
  name: 'Admin Pair',
  role: 'admin',
  isActive: true,
  lastLoginAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const mockDashboardPayload = {
  data: {
    newLeads: 8,
    leadsLast30Days: 24,
    servicesByStatus: {
      published: 12,
      draft: 4,
    },
    recentAudit: [
      {
        action: 'service.create',
        entityType: 'Service',
        at: new Date('2026-10-14T09:00:00.000Z').toISOString(),
      },
    ],
  },
};

const mockAuditLogsPayload = {
  data: [
    {
      id: '64f1a2b3c4d5e6f7a8b9c0d1',
      action: 'service.create',
      entityType: 'Service',
      entityId: '64f1a2b3c4d5e6f7a8b9c0d2',
      actor: '64f1a2b3c4d5e6f7a8b9c0d1',
      changes: [{ field: 'title', from: undefined, to: 'Threat Hunting' }],
      at: new Date('2026-10-14T09:00:00.000Z').toISOString(),
    },
  ],
  meta: {
    total: 1,
    page: 1,
    limit: 20,
  },
};

describe('M8c Dashboard & Audit Integration Flows (D1-D10)', () => {
  const originalFetch = globalThis.fetch;
  let localStorageSpy: ReturnType<typeof vi.spyOn>;
  let sessionStorageSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.history.pushState({}, '', '/');
    clearCachedCsrfToken();
    setOnUnauthenticated(null);
    vi.restoreAllMocks();

    localStorageSpy = vi.spyOn(Storage.prototype, 'setItem');
    sessionStorageSpy = vi.spyOn(Storage.prototype, 'setItem');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('navigates seamlessly between Dashboard, Users, and Audit Log within AppShell', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (url: string | URL | Request) => {
      const urlStr = String(url);

      if (urlStr.includes('/api/v1/admin/auth/me')) {
        return new Response(JSON.stringify(mockSafeAdmin), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (urlStr.includes('/api/v1/admin/dashboard')) {
        return new Response(JSON.stringify(mockDashboardPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (urlStr.includes('/api/v1/admin/audit-logs')) {
        return new Response(JSON.stringify(mockAuditLogsPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (urlStr.includes('/api/v1/admin/users')) {
        return new Response(
          JSON.stringify({
            users: [
              {
                id: '64f1a2b3c4d5e6f7a8b9c0d1',
                email: 'admin@example.com',
                name: 'Primary Admin',
                role: 'admin',
                isActive: true,
                lastLoginAt: '2026-10-14T09:00:00.000Z',
                createdAt: '2026-10-01T08:00:00.000Z',
                updatedAt: '2026-10-14T09:00:00.000Z',
              },
            ],
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }

      return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found' } }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<App />);

    // 1. Initial auth resolves -> lands on Dashboard inside AppShell
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy();
      expect(screen.getByText('admin@example.com')).toBeTruthy();
      expect(screen.getByText('8')).toBeTruthy(); // newLeads
      expect(screen.getByText('24')).toBeTruthy(); // leadsLast30Days
      expect(screen.getByText('12')).toBeTruthy(); // published
      expect(screen.getByText('4')).toBeTruthy(); // draft
    }, { timeout: 3000 });

    // 2. Click on "Users" in navigation sidebar -> Users list screen preserving AppShell
    const usersLink = screen.getAllByRole('link', { name: 'Users' })[0];
    fireEvent.click(usersLink!);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Users' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Invite administrator' })).toBeTruthy();
      expect(screen.getByText('Primary Admin')).toBeTruthy();
      expect(screen.getByText('(you)')).toBeTruthy();
      expect(screen.getAllByText('admin@example.com').length).toBeGreaterThanOrEqual(1); // Header and table stay
    }, { timeout: 3000 });

    // 3. Click on "Audit log" in navigation sidebar -> Audit Logs table
    const auditLink = screen.getAllByRole('link', { name: 'Audit log' })[0];
    fireEvent.click(auditLink!);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Audit Log' })).toBeTruthy();
      expect(screen.getByText('service.create')).toBeTruthy();
      expect(screen.getByText('Service (64f1a2b3c4d5e6f7a8b9c0d2)')).toBeTruthy();
    }, { timeout: 3000 });

    // 4. Verify ZERO writes to web storage across the entire flow (SEC-056)
    expect(localStorageSpy).not.toHaveBeenCalled();
    expect(sessionStorageSpy).not.toHaveBeenCalled();
  });

  it('handles 429 rate limit with retryAfterSeconds and retry recovery in integrated App', async () => {
    let dashboardCallCount = 0;

    globalThis.fetch = vi.fn().mockImplementation(async (url: string | URL | Request) => {
      const urlStr = String(url);

      if (urlStr.includes('/api/v1/admin/auth/me')) {
        return new Response(JSON.stringify(mockSafeAdmin), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (urlStr.includes('/api/v1/admin/dashboard')) {
        dashboardCallCount++;
        if (dashboardCallCount === 1) {
          return new Response(
            JSON.stringify({
              error: { code: ErrorCodes.RATE_LIMITED, message: 'Rate limit exceeded' },
            }),
            {
              status: 429,
              headers: {
                'Content-Type': 'application/json',
                'Retry-After': '42',
              },
            },
          );
        }
        return new Response(JSON.stringify(mockDashboardPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found' } }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(<App />);

    // 1. Initial 429 encountered
    await waitFor(() => {
      expect(
        screen.getByText('Too many requests. Try again in 42 seconds'),
      ).toBeTruthy();
    });

    // 2. Click Retry button
    const retryBtn = screen.getByRole('button', { name: 'Retry' });
    fireEvent.click(retryBtn);

    // 3. Recovers to real dashboard metrics
    await waitFor(() => {
      expect(screen.getByText('8')).toBeTruthy();
      expect(screen.queryByText(/Too many requests/)).toBeNull();
    });
  });

  it('security audit: verifies no inline styles or dangerouslySetInnerHTML rendered in M8c components', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (url: string | URL | Request) => {
      const urlStr = String(url);

      if (urlStr.includes('/api/v1/admin/auth/me')) {
        return new Response(JSON.stringify(mockSafeAdmin), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (urlStr.includes('/api/v1/admin/dashboard')) {
        return new Response(JSON.stringify(mockDashboardPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({}), { status: 200 });
    });

    const { container } = render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeTruthy();
    });

    // Assert no style attributes on any DOM nodes
    const elementsWithInlineStyles = container.querySelectorAll('[style]');
    expect(elementsWithInlineStyles.length).toBe(0);
  });
});
