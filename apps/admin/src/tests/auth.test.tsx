import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from '../auth/AuthContext.js';
import { RequireAuth } from '../auth/RequireAuth.js';
import { LoginPage } from '../pages/LoginPage.js';
import { DashboardPage } from '../pages/DashboardPage.js';
import { setOnUnauthenticated, clearCachedCsrfToken } from '../api/client.js';

describe('Admin Auth State Machine & Initial Auth Tests (D6)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearCachedCsrfToken();
    setOnUnauthenticated(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  describe('Initial GET /admin/auth/me State Machine (D6)', () => {
    it('sets status to authenticated when GET /admin/auth/me returns 200', async () => {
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

      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(mockUser), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      function TestStatusComponent() {
        const { status, user } = useAuth();
        return (
          <div>
            <span data-testid="status">{status}</span>
            <span data-testid="email">{user?.email ?? 'none'}</span>
          </div>
        );
      }

      render(
        <AuthProvider>
          <TestStatusComponent />
        </AuthProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('status').textContent).toBe('authenticated');
      });
      expect(screen.getByTestId('email').textContent).toBe('admin@example.com');
    });

    it('sets status to anonymous when GET /admin/auth/me returns 401', async () => {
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

      function TestStatusComponent() {
        const { status, user } = useAuth();
        return (
          <div>
            <span data-testid="status">{status}</span>
            <span data-testid="email">{user?.email ?? 'none'}</span>
          </div>
        );
      }

      render(
        <AuthProvider>
          <TestStatusComponent />
        </AuthProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('status').textContent).toBe('anonymous');
      });
      expect(screen.getByTestId('email').textContent).toBe('none');
    });

    it('sets status to anonymous when GET /admin/auth/me returns 403 MFA_REQUIRED (D6)', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: 'MFA_REQUIRED', message: 'MFA verification required' },
          }),
          {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

      function TestStatusComponent() {
        const { status, user } = useAuth();
        return (
          <div>
            <span data-testid="status">{status}</span>
            <span data-testid="email">{user?.email ?? 'none'}</span>
          </div>
        );
      }

      render(
        <AuthProvider>
          <TestStatusComponent />
        </AuthProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('status').textContent).toBe('anonymous');
      });
      expect(screen.getByTestId('email').textContent).toBe('none');
    });

    it('sets status to error when GET /admin/auth/me fails with a network error and allows retry', async () => {
      let callCount = 0;
      globalThis.fetch = vi.fn().mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: '64f1a2b3c4d5e6f7a8b9c0d1',
              email: 'admin@example.com',
              name: 'Admin User',
              role: 'admin',
              isActive: true,
              lastLoginAt: null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      });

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
        expect(screen.getByText('Cannot reach the server')).toBeDefined();
      });

      const retryBtn = screen.getByRole('button', { name: /retry/i });
      expect(retryBtn).toBeDefined();

      fireEvent.click(retryBtn);

      await waitFor(() => {
        expect(screen.getByText(/Dashboard/i)).toBeDefined();
      });
    });

    it('sets status to error when GET /admin/auth/me returns 500 and allows retry', async () => {
      let callCount = 0;
      globalThis.fetch = vi.fn().mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: { code: 'INTERNAL', message: 'Internal Server Error' },
              }),
              {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
              },
            ),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: '64f1a2b3c4d5e6f7a8b9c0d1',
              email: 'admin@example.com',
              name: 'Admin User',
              role: 'admin',
              isActive: true,
              lastLoginAt: null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      });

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
        expect(screen.getByText('Cannot reach the server')).toBeDefined();
      });

      const retryBtn = screen.getByRole('button', { name: /retry/i });
      expect(retryBtn).toBeDefined();

      fireEvent.click(retryBtn);

      await waitFor(() => {
        expect(screen.getByText(/Dashboard/i)).toBeDefined();
      });
    });
  });
});
