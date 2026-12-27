import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import App from './App.js';
import { clearCachedCsrfToken, setOnUnauthenticated } from './api/client.js';

const mockUser = {
  id: '64f1a2b3c4d5e6f7a8b9c0d1',
  email: 'admin@example.com',
  name: 'Admin Pair',
  role: 'admin',
  isActive: true,
  lastLoginAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('Route-level code splitting & navigation (M8h-1 ITEM D)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    clearCachedCsrfToken();
    setOnUnauthenticated(null);
    vi.restoreAllMocks();
    window.history.pushState({}, '', '/');
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('renders fallback with role=status while loading lazy route', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/auth/me')) {
        return Promise.resolve(
          new Response(JSON.stringify(mockUser), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 20 } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    window.history.pushState({}, '', '/audit-logs');
    render(<App />);

    // Fallback has role="status" and text "Loading..." after auth verification
    await waitFor(() => {
      const fallback = screen.getByRole('status');
      expect(fallback).toBeTruthy();
      expect(fallback.textContent).toContain('Loading...');
    });
  });

  it('renders lazy route page after the fallback', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/auth/me')) {
        return Promise.resolve(
          new Response(JSON.stringify(mockUser), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (url.includes('/api/v1/admin/audit-logs')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 20 } }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    window.history.pushState({}, '', '/audit-logs');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Audit Log' })).toBeTruthy();
    });
  });

  it('unknown paths still show NotFound', async () => {
    window.history.pushState({}, '', '/non-existent-admin-path');
    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: '404' })).toBeTruthy();
      expect(screen.getByText(/page you are looking for does not exist/i)).toBeTruthy();
    });
  });
});
