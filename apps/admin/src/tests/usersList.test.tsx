import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UsersPage } from '../pages/UsersPage.js';
import { AuthContext } from '../auth/AuthContext.js';
import type { AuthContextValue } from '../auth/types.js';
import * as client from '../api/client.js';
import { ApiError } from '../api/client.js';

describe('UsersPage and UsersTable (ITEM C, D2, D3)', () => {
  const currentUser = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    email: 'admin@example.com',
    name: 'Primary Admin',
    role: 'admin' as const,
    isActive: true,
    lastLoginAt: new Date('2026-10-17T10:00:00.000Z'),
    createdAt: new Date('2026-10-01T08:00:00.000Z'),
    updatedAt: new Date('2026-10-17T10:00:00.000Z'),
  };

  const editorUser = {
    id: '64f1a2b3c4d5e6f7a8b9c0d2',
    email: 'editor@example.com',
    name: 'Staff Editor',
    role: 'editor' as const,
    isActive: false,
    lastLoginAt: null,
    createdAt: new Date('2026-10-05T09:00:00.000Z'),
    updatedAt: new Date('2026-10-10T12:00:00.000Z'),
  };

  const mockAuthContext: AuthContextValue = {
    status: 'authenticated',
    user: currentUser,
    sessionExpired: false,
    sessionExpiredMessage: null,
    errorMessage: null,
    login: vi.fn(),
    verifyMfa: vi.fn(),
    logout: vi.fn(),
    clearSessionExpired: vi.fn(),
    retryCheckAuth: vi.fn(),
    setPendingEnrollment: vi.fn(),
    setAuthenticatedUser: vi.fn(),
    resetPendingMfa: vi.fn(),
  };

  function renderPage(authVal: AuthContextValue = mockAuthContext) {
    return render(
      <AuthContext.Provider value={authVal}>
        <MemoryRouter initialEntries={['/users']}>
          <UsersPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
  }

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders page header, step note, and table column headers with scope=col', async () => {
    vi.spyOn(client, 'listUsers').mockResolvedValue({
      users: [currentUser, editorUser],
    });

    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: /users/i })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Invite administrator' }),
    ).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByRole('table')).toBeTruthy();
    });

    expect(screen.getByRole('columnheader', { name: /^name$/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /^email$/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /^role$/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /^status$/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /^last sign-in$/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /^created$/i })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /^actions$/i })).toBeTruthy();

    const headers = screen.getAllByRole('columnheader');
    headers.forEach((h) => {
      expect(h.getAttribute('scope')).toBe('col');
    });
  });

  it('renders user rows with data, (you) marker for current user, and "Never" for null lastLoginAt', async () => {
    vi.spyOn(client, 'listUsers').mockResolvedValue({
      users: [currentUser, editorUser],
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Primary Admin')).toBeTruthy();
    });

    expect(screen.getByText('(you)')).toBeTruthy();
    expect(screen.getByText('admin@example.com')).toBeTruthy();
    expect(screen.getByText('Staff Editor')).toBeTruthy();
    expect(screen.getByText('editor@example.com')).toBeTruthy();
    expect(screen.getByText('Never')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
    expect(screen.getByText('Inactive')).toBeTruthy();
  });

  it('renders empty state when users array is empty', async () => {
    vi.spyOn(client, 'listUsers').mockResolvedValue({ users: [] });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/no users found/i)).toBeTruthy();
    });
  });

  it('renders error alert and Retry button on fetch error, and retries when clicked', async () => {
    const listSpy = vi.spyOn(client, 'listUsers')
      .mockRejectedValueOnce(new Error('Network error loading users'))
      .mockResolvedValueOnce({ users: [currentUser] });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Network error loading users')).toBeTruthy();
    });

    const retryBtn = screen.getByRole('button', { name: /retry/i });
    expect(retryBtn).toBeTruthy();

    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.getByText('Primary Admin')).toBeTruthy();
    });
    expect(listSpy).toHaveBeenCalledTimes(2);
  });

  it('renders 429 rate limit error with retry countdown when retryAfterSeconds is present', async () => {
    vi.spyOn(client, 'listUsers').mockRejectedValue(
      new ApiError({
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Too many requests',
        retryAfterSeconds: 25,
      }),
    );

    renderPage();

    await waitFor(() => {
      expect(
        screen.getByText(/too many requests\. try again in 25 seconds/i),
      ).toBeTruthy();
    });
  });

  it('renders generic 429 rate limit error when retryAfterSeconds is absent', async () => {
    vi.spyOn(client, 'listUsers').mockRejectedValue(
      new ApiError({
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Too many requests',
      }),
    );

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/too many requests\. try again later/i)).toBeTruthy();
    });
  });
});
