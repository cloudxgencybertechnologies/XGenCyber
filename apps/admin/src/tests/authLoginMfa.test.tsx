import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext.js';
import { RequireAuth } from '../auth/RequireAuth.js';
import { LoginPage } from '../pages/LoginPage.js';
import { DashboardPage } from '../pages/DashboardPage.js';
import { setOnUnauthenticated, clearCachedCsrfToken } from '../api/client.js';

describe('Login & MFA Flow Walkthrough (D8, D10)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearCachedCsrfToken();
    setOnUnauthenticated(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('walks through login, MFA code entry, dashboard display, and logout', async () => {
    // Step 0: Initially unauthenticated
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/admin/auth/me') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: 'UNAUTHENTICATED', message: 'No session' },
            }),
            {
              status: 401,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      }
      if (url === '/api/v1/admin/auth/login') {
        return Promise.resolve(
          new Response(JSON.stringify({ stage: 'pending_mfa' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url === '/api/v1/admin/auth/mfa/verify') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              user: {
                id: '64f1a2b3c4d5e6f7a8b9c0d1',
                email: 'test@example.com',
                name: 'Test Admin',
                role: 'admin',
                isActive: true,
                lastLoginAt: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      }
      if (url === '/api/v1/admin/auth/logout') {
        return Promise.resolve(
          new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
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

    // Step 1: Wait for initial /me check to complete -> Login form shown
    await waitFor(() => {
      expect(screen.getByLabelText(/Email address/i)).toBeTruthy();
    });

    // Enter credentials
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'admin@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'SecretPassword123!' },
    });

    // Submit credentials
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    // Step 2: MFA code step rendered
    await waitFor(() => {
      expect(screen.getByLabelText(/Authentication Code/i)).toBeTruthy();
    });
    expect(screen.getByText(/Enter your two-factor authentication code/i)).toBeTruthy();

    // Enter MFA code
    fireEvent.change(screen.getByLabelText(/Authentication Code/i), {
      target: { value: '123456' },
    });

    // Submit MFA code
    fireEvent.click(screen.getByRole('button', { name: /Verify MFA Code/i }));

    // Step 3: Navigates to Dashboard
    await waitFor(() => {
      expect(screen.getByText('Dashboard (Placeholder)')).toBeTruthy();
    });
    expect(screen.getByText('test@example.com')).toBeTruthy();
    expect(screen.getByText('ADMIN')).toBeTruthy();

    // Step 4: Logout
    fireEvent.click(screen.getByRole('button', { name: /Sign out/i }));

    // Redirected back to login
    await waitFor(() => {
      expect(screen.getByLabelText(/Email address/i)).toBeTruthy();
    });
  });

  it('displays ApiError message for INVALID_CREDENTIALS on login failure, never raw server details', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/admin/auth/me') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: 'UNAUTHENTICATED', message: 'Not logged in' },
            }),
            {
              status: 401,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      }
      if (url === '/api/v1/admin/auth/login') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: {
                code: 'INVALID_CREDENTIALS',
                message: 'Invalid email or password',
                details: { internalDbQuery: 'SELECT * FROM users WHERE...' },
              },
            }),
            {
              status: 401,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Email address/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'wrong@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'WrongPassword123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(screen.getByText('Invalid email or password')).toBeTruthy();
    });
    expect(screen.queryByText(/SELECT/)).toBeNull();
  });

  it('displays rate limit message including retryAfterSeconds when rate limited', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/admin/auth/me') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: 'UNAUTHENTICATED', message: 'Not logged in' },
            }),
            {
              status: 401,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      }
      if (url === '/api/v1/admin/auth/login') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: {
                code: 'RATE_LIMITED',
                message: 'Too many login attempts',
              },
            }),
            {
              status: 429,
              headers: {
                'Content-Type': 'application/json',
                'Retry-After': '45',
              },
            },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Email address/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'spam@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'Password123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Too many login attempts\. Please try again in 45 seconds\./i),
      ).toBeTruthy();
    });
  });
});
