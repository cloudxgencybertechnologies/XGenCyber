import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext.js';
import { ProfilePage } from '../pages/ProfilePage.js';
import {
  clearCachedCsrfToken,
  setCachedCsrfToken,
  getCachedCsrfToken,
  setOnUnauthenticated,
} from '../api/client.js';

describe('Admin Profile Password Management (D6, D7, D10)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearCachedCsrfToken();
    setOnUnauthenticated(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('change password maps INVALID_PASSWORD and REAUTH_LIMIT_EXCEEDED (D6, D7, D10)', async () => {
    let attempt = 0;
    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/admin/auth/me') {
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
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url === '/api/v1/admin/auth/sessions') {
        return Promise.resolve(
          new Response(JSON.stringify({ sessions: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url === '/api/v1/admin/auth/csrf') {
        return Promise.resolve(
          new Response(JSON.stringify({ csrfToken: 'mock-csrf' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url === '/api/v1/admin/auth/change-password') {
        attempt++;
        if (attempt === 1) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: {
                  code: 'INVALID_PASSWORD',
                  message: 'Password is too common and was found on a breached list.',
                },
              }),
              { status: 400, headers: { 'Content-Type': 'application/json' } },
            ),
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: {
                code: 'REAUTH_LIMIT_EXCEEDED',
                message: 'Too many incorrect password attempts. Session terminated.',
              },
            }),
            { status: 401, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unexpected url: ${url}`));
    });
    globalThis.fetch = mockFetch;

    render(
      <MemoryRouter initialEntries={['/profile']}>
        <AuthProvider>
          <ProfilePage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Current Password/i)).toBeTruthy();
    });

    // Attempt 1: INVALID_PASSWORD
    fireEvent.change(screen.getByLabelText(/Current Password/i), {
      target: { value: 'CurrentPass123!' },
    });
    fireEvent.change(screen.getByLabelText(/^New Password/i), {
      target: { value: 'CommonPassword123!' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), {
      target: { value: 'CommonPassword123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Password is too common and was found on a breached list.'),
      ).toBeTruthy();
    });

    // Attempt 2: REAUTH_LIMIT_EXCEEDED
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Session ended due to repeated failed password attempts/i),
      ).toBeTruthy();
    });
  });

  it('change password clears cached CSRF token and stays signed in (D7, D10)', async () => {
    setCachedCsrfToken('prior-csrf-token');

    const mockFetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/v1/admin/auth/me') {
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
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url === '/api/v1/admin/auth/sessions') {
        return Promise.resolve(
          new Response(JSON.stringify({ sessions: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url === '/api/v1/admin/auth/change-password') {
        return Promise.resolve(
          new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.reject(new Error(`Unexpected url: ${url}`));
    });
    globalThis.fetch = mockFetch;

    render(
      <MemoryRouter initialEntries={['/profile']}>
        <AuthProvider>
          <ProfilePage />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/Current Password/i)).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Current Password/i), {
      target: { value: 'CurrentPass123!' },
    });
    fireEvent.change(screen.getByLabelText(/^New Password/i), {
      target: { value: 'FreshSuperSecure123!' },
    });
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), {
      target: { value: 'FreshSuperSecure123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    await waitFor(() => {
      expect(screen.getByText('Password updated successfully.')).toBeTruthy();
    });

    // CSRF token cache was cleared because session ID was regenerated on server
    expect(getCachedCsrfToken()).toBeNull();
  });
});
