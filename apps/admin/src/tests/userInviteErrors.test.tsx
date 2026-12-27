import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { UsersPage } from '../pages/UsersPage.js';
import { AuthContext } from '../auth/AuthContext.js';
import type { AuthContextValue } from '../auth/types.js';
import type { SafeUser } from '@site/shared';
import * as clientModule from '../api/client.js';

describe('UsersPage: Invite Administrator Error Handling (M8g2 ITEM C, D2)', () => {
  const mockAdminUser: SafeUser = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    email: 'admin@example.com',
    name: 'Primary Admin',
    role: 'admin',
    isActive: true,
    lastLoginAt: new Date('2026-10-17T10:00:00.000Z'),
    createdAt: new Date('2026-10-01T08:00:00.000Z'),
    updatedAt: new Date('2026-10-17T10:00:00.000Z'),
  };

  const mockAuthContext: AuthContextValue = {
    status: 'authenticated',
    user: mockAdminUser,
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

  let inviteUserSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.spyOn(clientModule, 'listUsers').mockResolvedValue({
      users: [mockAdminUser],
    });
    inviteUserSpy = vi.spyOn(clientModule, 'inviteUser');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderComponent = () =>
    render(
      <AuthContext.Provider value={mockAuthContext}>
        <UsersPage />
      </AuthContext.Provider>,
    );

  it('handles 400 INVALID_CURRENT_PASSWORD with warning text and clears password', async () => {
    inviteUserSpy.mockRejectedValueOnce(
      new clientModule.ApiError({
        status: 400,
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'Current password is incorrect',
      }),
    );

    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Invite administrator' }));
    fireEvent.click(screen.getByRole('button', { name: 'Invite administrator' }));

    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: 'New Admin' } });
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'new@example.com' } });
    const pwInput = screen.getByLabelText(/Current Password/i) as HTMLInputElement;
    fireEvent.change(pwInput, { target: { value: 'wrongPassword' } });

    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

    await waitFor(() => {
      expect(screen.getByText('Current password is incorrect')).toBeTruthy();
      expect(
        screen.getByText('Repeated wrong passwords will end your session'),
      ).toBeTruthy();
      expect(pwInput.value).toBe(''); // cleared after failure
    });
  });

  it('handles 401 REAUTH_LIMIT_EXCEEDED, clears fields and shows signed-out message without closing modal manually', async () => {
    inviteUserSpy.mockRejectedValueOnce(
      new clientModule.ApiError({
        status: 401,
        code: 'REAUTH_LIMIT_EXCEEDED',
        message: 'Too many incorrect password attempts. Session terminated.',
      }),
    );

    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Invite administrator' }));
    fireEvent.click(screen.getByRole('button', { name: 'Invite administrator' }));

    const nameInput = screen.getByLabelText(/Name/i) as HTMLInputElement;
    const emailInput = screen.getByLabelText(/Email/i) as HTMLInputElement;
    const pwInput = screen.getByLabelText(/Current Password/i) as HTMLInputElement;

    fireEvent.change(nameInput, { target: { value: 'New Admin' } });
    fireEvent.change(emailInput, { target: { value: 'new@example.com' } });
    fireEvent.change(pwInput, { target: { value: 'wrongPassword' } });

    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

    await waitFor(() => {
      expect(
        screen.getByText(
          'Too many incorrect password attempts. You have been signed out.',
        ),
      ).toBeTruthy();
      expect(nameInput.value).toBe('');
      expect(emailInput.value).toBe('');
      expect(pwInput.value).toBe('');
    });
  });

  it('prompts confirmation when closing modal with unsaved edits', async () => {
    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Invite administrator' }));
    fireEvent.click(screen.getByRole('button', { name: 'Invite administrator' }));

    const nameInput = screen.getByLabelText(/Name/i);
    fireEvent.change(nameInput, { target: { value: 'Partial Edit' } });

    const closeBtn = screen.getByRole('button', { name: 'Close modal' });
    fireEvent.click(closeBtn);

    // Confirm dialog appears
    expect(screen.getByText('Discard unsaved invitation?')).toBeTruthy();

    // Cancel keeping modal open
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByText('Discard unsaved invitation?')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Invite administrator' })).toBeTruthy();

    // Discard closes modal
    fireEvent.click(closeBtn);
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('dialog', { name: 'Invite administrator' })).toBeNull();
  });

  it('plain 401 UNAUTHENTICATED does not show the too-many-attempts text', async () => {
    inviteUserSpy.mockRejectedValueOnce(
      new clientModule.ApiError({ status: 401, code: 'UNAUTHENTICATED', message: 'Authentication required' }),
    );
    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Invite administrator' }));
    fireEvent.click(screen.getByRole('button', { name: 'Invite administrator' }));
    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: 'Admin' } });
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'admin@example.com' } });
    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'pass123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

    await waitFor(() => {
      expect(screen.queryByText(/Too many incorrect password attempts/i)).toBeNull();
      expect(screen.getByText('Authentication required')).toBeTruthy();
    });
  });

  it('handles 400 VALIDATION_ERROR by populating error summary and focusing first invalid field', async () => {
    inviteUserSpy.mockRejectedValueOnce(
      new clientModule.ApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: { name: { _errors: ['Name is invalid'] }, email: { _errors: ['Email is invalid'] } },
      }),
    );
    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Invite administrator' }));
    fireEvent.click(screen.getByRole('button', { name: 'Invite administrator' }));
    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: 'Admin' } });
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'admin@example.com' } });
    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'pass123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

    await waitFor(() => {
      expect(screen.getByText(/Please correct the errors before submitting/i)).toBeTruthy();
      expect(screen.getAllByText('Name is invalid').length).toBe(2);
      expect(document.activeElement).toBe(screen.getByLabelText(/Name/i));
    });
  });
});
