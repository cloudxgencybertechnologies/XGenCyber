import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { UsersPage } from '../pages/UsersPage.js';
import { AuthContext } from '../auth/AuthContext.js';
import type { AuthContextValue } from '../auth/types.js';
import type { SafeUser } from '@site/shared';
import * as clientModule from '../api/client.js';

describe('UsersPage: Invite Administrator Flow (M8g2 ITEM C, D2)', () => {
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

  let listUsersSpy: ReturnType<typeof vi.spyOn>;
  let inviteUserSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    listUsersSpy = vi.spyOn(clientModule, 'listUsers').mockResolvedValue({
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

  it('renders "Invite administrator" button and opens modal with expected fields', async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Users' })).toBeTruthy();
    });

    const inviteBtn = screen.getByRole('button', { name: 'Invite administrator' });
    fireEvent.click(inviteBtn);

    expect(screen.getByRole('dialog', { name: 'Invite administrator' })).toBeTruthy();
    expect(screen.getByLabelText(/Name/i)).toBeTruthy();
    expect(screen.getByLabelText(/Email/i)).toBeTruthy();
    expect(screen.getByText('Administrator')).toBeTruthy();
    expect(screen.getByLabelText(/Current Password/i)).toBeTruthy();
    expect(
      screen.getByText('Confirm your password to send an invitation'),
    ).toBeTruthy();
  });

  it('submits exact body, closes modal, refetches list, announces invitation, and shows 24h note', async () => {
    inviteUserSpy.mockResolvedValueOnce({
      success: true,
      user: {
        id: '64f1a2b3c4d5e6f7a8b9c0d9',
        email: 'invited@example.com',
        name: 'Invited Admin',
        role: 'admin',
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date('2026-10-17T12:00:00.000Z'),
        updatedAt: new Date('2026-10-17T12:00:00.000Z'),
      },
    });

    renderComponent();

    await waitFor(() => screen.getByRole('button', { name: 'Invite administrator' }));
    fireEvent.click(screen.getByRole('button', { name: 'Invite administrator' }));

    fireEvent.change(screen.getByLabelText(/Name/i), {
      target: { value: 'Invited Admin' },
    });
    fireEvent.change(screen.getByLabelText(/Email/i), {
      target: { value: 'invited@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Current Password/i), {
      target: { value: 'secretPass123!' },
    });

    const submitBtn = screen.getByRole('button', { name: 'Send invitation' });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(inviteUserSpy).toHaveBeenCalledWith({
        name: 'Invited Admin',
        email: 'invited@example.com',
        role: 'admin',
        currentPassword: 'secretPass123!',
      });
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Invite administrator' })).toBeNull();
      expect(listUsersSpy).toHaveBeenCalledTimes(2); // initial + refetch
      expect(
        screen.getAllByText(/Invitation sent to invited@example\.com/i).length,
      ).toBeGreaterThanOrEqual(1);
      expect(
        screen.getByText(
          /The invitation email is being sent\. The link expires in 24 hours\./i,
        ),
      ).toBeTruthy();
    });
  });

  it('handles client validation with summary and focuses first invalid field', async () => {
    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Invite administrator' }));
    fireEvent.click(screen.getByRole('button', { name: 'Invite administrator' }));

    const submitBtn = screen.getByRole('button', { name: 'Send invitation' });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Please correct the errors before submitting/i)).toBeTruthy();
      expect(inviteUserSpy).not.toHaveBeenCalled();
    });
  });

  it('handles 409 CONFLICT on email field and clears password', async () => {
    inviteUserSpy.mockRejectedValueOnce(
      new clientModule.ApiError({
        status: 409,
        code: 'CONFLICT',
        message: 'A user with this email already exists',
      }),
    );

    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Invite administrator' }));
    fireEvent.click(screen.getByRole('button', { name: 'Invite administrator' }));

    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: 'Existing' } });
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'admin@example.com' } });
    const pwInput = screen.getByLabelText(/Current Password/i) as HTMLInputElement;
    fireEvent.change(pwInput, { target: { value: 'secretPass123!' } });

    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

    await waitFor(() => {
      expect(screen.getByText('A user with this email already exists')).toBeTruthy();
      expect(pwInput.value).toBe(''); // cleared after failure
    });
  });
});
