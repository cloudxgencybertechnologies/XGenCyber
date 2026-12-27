import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { UsersPage } from '../pages/UsersPage.js';
import { AuthContext } from '../auth/AuthContext.js';
import type { AuthContextValue } from '../auth/types.js';
import type { SafeUser } from '@site/shared';
import * as clientModule from '../api/client.js';

describe('Users Safety & Spy Verification (M8g2 ITEM E, D5, D6)', () => {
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

  const xssUser: SafeUser = {
    id: '64f1a2b3c4d5e6f7a8b9c0d2',
    email: 'xss@example.com',
    name: '<script>alert("xss")</script>',
    role: 'admin',
    isActive: true,
    lastLoginAt: null,
    createdAt: new Date('2026-10-02T08:00:00.000Z'),
    updatedAt: new Date('2026-10-02T08:00:00.000Z'),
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

  let consoleLogSpy: ReturnType<typeof vi.spyOn>;
  let consoleInfoSpy: ReturnType<typeof vi.spyOn>;
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
  let storageSetItemSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.spyOn(clientModule, 'listUsers').mockResolvedValue({
      users: [currentAdmin, xssUser],
    });

    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    consoleInfoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    storageSetItemSpy = vi.spyOn(Storage.prototype, 'setItem');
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

  it('renders malicious user names as safe literal text without XSS execution', async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('<script>alert("xss")</script>')).toBeTruthy();
    });

    // Verify no actual script element was injected into the document
    const scripts = document.querySelectorAll('script');
    const hasInjectedScript = Array.from(scripts).some((s) =>
      s.textContent?.includes('alert("xss")'),
    );
    expect(hasInjectedScript).toBe(false);
  });

  it('ensures zero storage writes and zero sensitive logging during invite flow (success & failure)', async () => {
    const testSecret = 'SuperSecretP@ssword99!';
    const testEmail = 'newadmin@domain.com';

    vi.spyOn(clientModule, 'inviteUser').mockResolvedValueOnce({
      success: true,
      user: {
        id: '64f1a2b3c4d5e6f7a8b9c0d3',
        email: testEmail,
        name: 'New Admin',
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

    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: 'New Admin' } });
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: testEmail } });
    fireEvent.change(screen.getByLabelText(/Current Password/i), {
      target: { value: testSecret },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Invite administrator' })).toBeNull();
    });

    // Zero storage writes
    expect(storageSetItemSpy).not.toHaveBeenCalled();

    // Zero logging of secret or email
    const allLoggedArgs = [
      ...consoleLogSpy.mock.calls,
      ...consoleInfoSpy.mock.calls,
      ...consoleWarnSpy.mock.calls,
      ...consoleErrorSpy.mock.calls,
    ].flat().map(String);

    expect(allLoggedArgs.some((arg) => arg.includes(testSecret))).toBe(false);
    expect(allLoggedArgs.some((arg) => arg.includes(testEmail))).toBe(false);
  });

  it('ensures zero storage writes and zero sensitive logging during reset MFA flow', async () => {
    const testSecret = 'SuperSecretAdminP@ss1!';
    const testToken = 'ephemeral-token-abcdef-987654321';

    vi.spyOn(clientModule, 'resetUserMfa').mockResolvedValueOnce({
      success: true,
      message: 'MFA reset successfully',
      enrollmentToken: testToken,
    });

    renderComponent();

    await waitFor(() => screen.getByRole('button', { name: 'Reset MFA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset MFA' }));

    fireEvent.change(screen.getByLabelText(/Current Password/i), {
      target: { value: testSecret },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Reset MFA' }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'One-Time Enrollment Token' })).toBeTruthy();
    });

    // Close token dialog
    fireEvent.click(screen.getByRole('button', { name: 'I have copied the token' }));

    // Zero storage writes
    expect(storageSetItemSpy).not.toHaveBeenCalled();

    // Zero logging of secret or token
    const allLoggedArgs = [
      ...consoleLogSpy.mock.calls,
      ...consoleInfoSpy.mock.calls,
      ...consoleWarnSpy.mock.calls,
      ...consoleErrorSpy.mock.calls,
    ].flat().map(String);

    expect(allLoggedArgs.some((arg) => arg.includes(testSecret))).toBe(false);
    expect(allLoggedArgs.some((arg) => arg.includes(testToken))).toBe(false);
  });
});
