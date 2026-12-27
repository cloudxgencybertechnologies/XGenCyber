import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { UsersPage } from '../pages/UsersPage.js';
import { AuthContext } from '../auth/AuthContext.js';
import type { AuthContextValue } from '../auth/types.js';
import type { SafeUser } from '@site/shared';
import * as clientModule from '../api/client.js';

describe('UsersTable: Reset MFA Flow (M8g2 ITEM D, D3)', () => {
  const currentAdmin: SafeUser = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    email: 'admin@example.com',
    name: 'Primary Admin',
    role: 'admin',
    isActive: true,
    lastLoginAt: new Date('2026-10-17T10:00:00.000Z'),
    createdAt: new Date('2026-10-01T08:00:00.000Z'),
    updatedAt: new Date('2026-10-17T10:00:00.000Z'),
  };

  const targetAdmin: SafeUser = {
    id: '64f1a2b3c4d5e6f7a8b9c0d2',
    email: 'target@example.com',
    name: 'Target Admin',
    role: 'admin',
    isActive: true,
    lastLoginAt: new Date('2026-10-16T10:00:00.000Z'),
    createdAt: new Date('2026-10-05T08:00:00.000Z'),
    updatedAt: new Date('2026-10-16T10:00:00.000Z'),
  };

  const mockAuthContext: AuthContextValue = {
    status: 'authenticated',
    user: currentAdmin,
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
  let resetUserMfaSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    listUsersSpy = vi.spyOn(clientModule, 'listUsers').mockResolvedValue({
      users: [currentAdmin, targetAdmin],
    });
    resetUserMfaSpy = vi.spyOn(clientModule, 'resetUserMfa');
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

  it('shows "Another administrator must reset your MFA" on own row and "Reset MFA" button on target row', async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Target Admin')).toBeTruthy();
    });

    expect(
      screen.getByText('Another administrator must reset your MFA'),
    ).toBeTruthy();

    const resetButtons = screen.getAllByRole('button', { name: 'Reset MFA' });
    expect(resetButtons.length).toBe(1);
  });

  it('opens re-auth modal, displays target details and explanation, submits exact body and displays enrollment token once', async () => {
    resetUserMfaSpy.mockResolvedValueOnce({
      success: true,
      message: 'MFA reset successfully. User must enroll again.',
      enrollmentToken: 'test-enrollment-token-xyz-12345',
    });

    renderComponent();

    await waitFor(() => screen.getByRole('button', { name: 'Reset MFA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset MFA' }));

    // Verify modal content
    expect(screen.getByRole('dialog', { name: 'Reset MFA for Target Admin' })).toBeTruthy();
    expect(
      screen.getByText(
        /This removes the user's authenticator and recovery codes, signs them out everywhere, and issues a one-time enrollment token\./i,
      ),
    ).toBeTruthy();
    expect(screen.getByText('Target Admin (target@example.com)')).toBeTruthy();

    const pwInput = screen.getByLabelText(/Current Password/i);
    fireEvent.change(pwInput, { target: { value: 'myAdminPassword123!' } });

    const confirmBtn = screen.getByRole('button', { name: 'Confirm and Reset MFA' });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(resetUserMfaSpy).toHaveBeenCalledWith(targetAdmin.id, {
        currentPassword: 'myAdminPassword123!',
      });
    });

    // MfaTokenModal appears
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'One-Time Enrollment Token' })).toBeTruthy();
      expect(screen.getByText('test-enrollment-token-xyz-12345')).toBeTruthy();
      expect(
        screen.getByText(
          /Give this token to Target Admin through a secure channel\. It expires in 1 hour and cannot be shown again\./i,
        ),
      ).toBeTruthy();
    });

    // Announce check: announces "MFA reset for Target Admin", never the token
    const liveRegions = document.querySelectorAll('[aria-live="polite"]');
    const liveText = Array.from(liveRegions).map((el) => el.textContent).join(' ');
    expect(liveText).toContain('MFA reset for Target Admin');
    expect(liveText).not.toContain('test-enrollment-token-xyz-12345');

    // Close token modal via "I have copied the token"
    const doneBtn = screen.getByRole('button', { name: 'I have copied the token' });
    fireEvent.click(doneBtn);

    // Ensure token is completely cleared from DOM
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'One-Time Enrollment Token' })).toBeNull();
      expect(screen.queryByText('test-enrollment-token-xyz-12345')).toBeNull();
    });
  });

  it('handles 400 INVALID_CURRENT_PASSWORD with warning and clears password', async () => {
    resetUserMfaSpy.mockRejectedValueOnce(
      new clientModule.ApiError({
        status: 400,
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'Current password is incorrect',
      }),
    );

    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Reset MFA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset MFA' }));

    const pwInput = screen.getByLabelText(/Current Password/i) as HTMLInputElement;
    fireEvent.change(pwInput, { target: { value: 'wrongPassword' } });

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Reset MFA' }));

    await waitFor(() => {
      expect(screen.getByText('Current password is incorrect')).toBeTruthy();
      expect(
        screen.getByText('Repeated wrong passwords will end your session'),
      ).toBeTruthy();
      expect(pwInput.value).toBe('');
    });
  });

  it('handles 404 NOT_FOUND user not found and refreshes list', async () => {
    resetUserMfaSpy.mockRejectedValueOnce(
      new clientModule.ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'User not found',
      }),
    );

    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Reset MFA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset MFA' }));

    const pwInput = screen.getByLabelText(/Current Password/i);
    fireEvent.change(pwInput, { target: { value: 'myAdminPassword123!' } });

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Reset MFA' }));

    await waitFor(() => {
      expect(screen.getByText('This user no longer exists')).toBeTruthy();
      expect(listUsersSpy).toHaveBeenCalledTimes(2); // refetch triggered
    });
  });

  it('handles 401 REAUTH_LIMIT_EXCEEDED, clears password and shows signed-out message without closing modal', async () => {
    resetUserMfaSpy.mockRejectedValueOnce(
      new clientModule.ApiError({
        status: 401,
        code: 'REAUTH_LIMIT_EXCEEDED',
        message: 'Too many incorrect password attempts. Session terminated.',
      }),
    );

    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Reset MFA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset MFA' }));

    const pwInput = screen.getByLabelText(/Current Password/i) as HTMLInputElement;
    fireEvent.change(pwInput, { target: { value: 'wrongPasswordAgain' } });

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Reset MFA' }));

    await waitFor(() => {
      expect(
        screen.getByText(
          'Too many incorrect password attempts. You have been signed out.',
        ),
      ).toBeTruthy();
      expect(pwInput.value).toBe('');
    });
  });

  it('plain 401 UNAUTHENTICATED does not show the too-many-attempts text', async () => {
    resetUserMfaSpy.mockRejectedValueOnce(
      new clientModule.ApiError({ status: 401, code: 'UNAUTHENTICATED', message: 'Authentication required' }),
    );
    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Reset MFA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset MFA' }));
    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'password123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Reset MFA' }));
    await waitFor(() => {
      expect(screen.queryByText(/Too many incorrect password attempts/i)).toBeNull();
      expect(screen.getByText('Authentication required')).toBeTruthy();
    });
  });

  it('400 with a message containing password but different code is shown as general error, not password-field error', async () => {
    resetUserMfaSpy.mockRejectedValueOnce(
      new clientModule.ApiError({ status: 400, code: 'VALIDATION_ERROR', message: 'password does not meet complexity' }),
    );
    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Reset MFA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset MFA' }));
    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'password123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Reset MFA' }));
    await waitFor(() => {
      expect(screen.queryByText('Repeated wrong passwords will end your session')).toBeNull();
      expect(screen.getByText('password does not meet complexity')).toBeTruthy();
    });
  });

  it('Escape closes token modal, clears token, and Copy button copies token to clipboard', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText: writeTextMock } });

    resetUserMfaSpy.mockResolvedValueOnce({
      success: true,
      message: 'MFA reset successfully.',
      enrollmentToken: 'ephemeral-token-esc-12345',
    });
    renderComponent();
    await waitFor(() => screen.getByRole('button', { name: 'Reset MFA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset MFA' }));
    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'password123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Reset MFA' }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'One-Time Enrollment Token' })).toBeTruthy();
      expect(document.body.textContent).toContain('ephemeral-token-esc-12345');
    });

    const copyBtn = screen.getByRole('button', { name: 'Copy token' });
    fireEvent.click(copyBtn);
    expect(writeTextMock).toHaveBeenCalledWith('ephemeral-token-esc-12345');

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'One-Time Enrollment Token' })).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset MFA' }));
    expect(screen.getByRole('dialog', { name: 'Reset MFA for Target Admin' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('ephemeral-token-esc-12345');
  });
});
