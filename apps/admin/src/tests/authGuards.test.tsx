import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from '../auth/AuthContext.js';
import { RequireAuth } from '../auth/RequireAuth.js';
import { RequireStage } from '../auth/RequireStage.js';
import { LoginPage } from '../pages/LoginPage.js';
import { DashboardPage } from '../pages/DashboardPage.js';
import { setOnUnauthenticated, clearCachedCsrfToken } from '../api/client.js';

describe('Admin Auth Guards & Stages (D7, D1, D2)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearCachedCsrfToken();
    setOnUnauthenticated(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('RequireAuth Guard & Session Expiration (D7)', () => {
    it('redirects unauthenticated user from protected route to /login', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: 'UNAUTHENTICATED', message: 'Authentication required' },
          }),
          {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<RequireAuth />}>
                <Route path="/dashboard" element={<DashboardPage />} />
              </Route>
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /XGenCyber.*Admin/i })).toBeTruthy();
      });
      expect(screen.getByLabelText(/Email address/i)).toBeTruthy();
    });

    it('displays session expired message when 401 triggers onUnauthenticated', async () => {
      const mockUser = {
        id: '64f1a2b3c4d5e6f7a8b9c0d1',
        email: 'admin@example.com',
        name: 'Admin User',
        role: 'admin',
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // 1. Initial /me succeeds
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(mockUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      function ProtectedActionComponent() {
        const [error, setError] = React.useState<string | null>(null);

        const triggerExpired = async () => {
          // Simulate API call returning 401
          globalThis.fetch = vi.fn().mockResolvedValue(
            new Response(
              JSON.stringify({
                error: { code: 'UNAUTHENTICATED', message: 'Session expired' },
              }),
              {
                status: 401,
                headers: { 'Content-Type': 'application/json' },
              },
            ),
          );

          try {
            const { apiFetch } = await import('../api/client.js');
            await apiFetch('/api/v1/admin/leads', (await import('@site/shared')).z.object({}));
          } catch (err: unknown) {
            setError((err as Error).message);
          }
        };

        return (
          <div>
            <DashboardPage />
            <button onClick={() => void triggerExpired()} data-testid="trigger-401">
              Trigger 401
            </button>
            {error && <span data-testid="error">{error}</span>}
          </div>
        );
      }

      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<RequireAuth />}>
                <Route path="/dashboard" element={<ProtectedActionComponent />} />
              </Route>
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Dashboard (Placeholder)')).toBeTruthy();
      });

      // Click button that triggers 401
      fireEvent.click(screen.getByTestId('trigger-401'));

      // RequireAuth should automatically bounce to /login with session expired message
      await waitFor(() => {
        expect(screen.getByText(/Your session has expired\. Please sign in again\./i)).toBeTruthy();
      });
    });
  });

  describe('RequireStage & pending_enrollment stage (D1, D2)', () => {
    it('transitions to pending_enrollment via setPendingEnrollment', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: 'UNAUTHENTICATED', message: 'Authentication required' },
          }),
          {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

      function TestStageComponent() {
        const { status, setPendingEnrollment } = useAuth();
        return (
          <div>
            <span data-testid="status">{status}</span>
            <button type="button" onClick={() => setPendingEnrollment()}>
              Go Pending Enrollment
            </button>
          </div>
        );
      }

      render(
        <AuthProvider>
          <TestStageComponent />
        </AuthProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('status').textContent).toBe('anonymous');
      });

      fireEvent.click(screen.getByRole('button', { name: 'Go Pending Enrollment' }));
      expect(screen.getByTestId('status').textContent).toBe('pending_enrollment');
    });

    it('RequireStage redirects to /login with setup interrupted message when pending_enrollment stage is lost', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: 'MFA_REQUIRED', message: 'MFA required' },
          }),
          {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

      render(
        <MemoryRouter initialEntries={['/enroll/setup']}>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<RequireStage stage="pending_enrollment" />}>
                <Route path="/enroll/setup" element={<div>Setup Page Content</div>} />
              </Route>
            </Routes>
          </AuthProvider>
        </MemoryRouter>,
      );

      // On /me 403, status is anonymous; /enroll/setup requires pending_enrollment.
      // It must redirect to /login and display the interruption message.
      await waitFor(() => {
        expect(
          screen.getByText(/Setup was interrupted\. Sign in again or ask an administrator to reissue your enrollment token\./i),
        ).toBeTruthy();
      });
    });
  });
});
