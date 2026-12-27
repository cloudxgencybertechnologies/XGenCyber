import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext.js';
import { ProfilePage } from '../pages/ProfilePage.js';
import { clearCachedCsrfToken, setOnUnauthenticated } from '../api/client.js';

describe('Admin Profile Active Sessions Management (D7, D10)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearCachedCsrfToken();
    setOnUnauthenticated(null);
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('revoking other session vs current session (D7, D10)', async () => {
    const mockSessions = [
      {
        publicId: 'current-sess-1',
        ipHash: 'ip-hash-current',
        userAgent: 'Firefox on Linux',
        createdAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        isCurrent: true,
      },
      {
        publicId: 'other-sess-2',
        ipHash: 'ip-hash-remote',
        userAgent: 'Chrome on Mac',
        createdAt: new Date().toISOString(),
        lastSeenAt: new Date().toISOString(),
        isCurrent: false,
      },
    ];

    const mockFetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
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
      if (url === '/api/v1/admin/auth/sessions' && init?.method === 'GET') {
        return Promise.resolve(
          new Response(JSON.stringify({ sessions: mockSessions }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url === '/api/v1/admin/auth/csrf') {
        return Promise.resolve(
          new Response(JSON.stringify({ csrfToken: 'session-csrf' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url === '/api/v1/admin/auth/sessions/other-sess-2' && init?.method === 'DELETE') {
        return Promise.resolve(
          new Response(JSON.stringify({ success: true, loggedOut: false }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url === '/api/v1/admin/auth/sessions/current-sess-1' && init?.method === 'DELETE') {
        return Promise.resolve(
          new Response(JSON.stringify({ success: true, loggedOut: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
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
      return Promise.reject(new Error(`Unexpected url: ${url}`));
    });
    globalThis.fetch = mockFetch;

    render(
      <MemoryRouter initialEntries={['/profile']}>
        <AuthProvider>
          <Routes>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/login" element={<div data-testid="login-screen">Login Page</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    // Wait for sessions to load
    await waitFor(() => {
      expect(screen.getByText('ID: other-sess-2')).toBeTruthy();
    });

    // Revoke other session
    const revokeButtons = screen.getAllByRole('button', { name: 'Revoke' });
    fireEvent.click(revokeButtons[1]!); // other-sess-2

    // Confirm dialog appears
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Revoke Session' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Revoke Session' }));

    await waitFor(() => {
      expect(screen.getByText('Session other-sess-2 revoked successfully.')).toBeTruthy();
    });

    // Revoke current session
    fireEvent.click(revokeButtons[0]!); // current-sess-1
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Yes, Sign Out' })).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Yes, Sign Out' }));

    // Land on login page
    await waitFor(() => {
      expect(screen.getByTestId('login-screen')).toBeTruthy();
    });
  });
});
