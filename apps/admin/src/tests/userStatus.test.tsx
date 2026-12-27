import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { UserStatusControl } from '../pages/users/UserStatusControl.js';
import * as client from '../api/client.js';

describe('UserStatusControl (ITEM D, D4)', () => {
  const activeAdmin = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    email: 'admin@example.com',
    name: 'Primary Admin',
    role: 'admin' as const,
    isActive: true,
    lastLoginAt: new Date('2026-10-17T10:00:00.000Z'),
    createdAt: new Date('2026-10-01T08:00:00.000Z'),
    updatedAt: new Date('2026-10-17T10:00:00.000Z'),
  };

  const otherActiveAdmin = {
    id: '64f1a2b3c4d5e6f7a8b9c0d2',
    email: 'admin2@example.com',
    name: 'Secondary Admin',
    role: 'admin' as const,
    isActive: true,
    lastLoginAt: new Date('2026-10-17T10:00:00.000Z'),
    createdAt: new Date('2026-10-02T08:00:00.000Z'),
    updatedAt: new Date('2026-10-17T10:00:00.000Z'),
  };

  const inactiveEditor = {
    id: '64f1a2b3c4d5e6f7a8b9c0d3',
    email: 'editor@example.com',
    name: 'Staff Editor',
    role: 'editor' as const,
    isActive: false,
    lastLoginAt: null,
    createdAt: new Date('2026-10-05T09:00:00.000Z'),
    updatedAt: new Date('2026-10-10T12:00:00.000Z'),
  };

  const announceMock = vi.fn();
  const onStatusUpdatedMock = vi.fn();

  beforeEach(() => {
    vi.restoreAllMocks();
    announceMock.mockClear();
    onStatusUpdatedMock.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders "You cannot deactivate your own account" and no Deactivate button for own row', () => {
    render(
      <UserStatusControl
        user={activeAdmin}
        isSelf={true}
        isLastActiveAdmin={false}
        onStatusUpdated={onStatusUpdatedMock}
        announce={announceMock}
      />,
    );

    expect(
      screen.getByText('You cannot deactivate your own account'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^deactivate$/i })).toBeNull();
  });

  it('renders disabled Deactivate button and "Last active administrator" text for last active admin', () => {
    render(
      <UserStatusControl
        user={activeAdmin}
        isSelf={false}
        isLastActiveAdmin={true}
        onStatusUpdated={onStatusUpdatedMock}
        announce={announceMock}
      />,
    );

    const btn = screen.getByRole('button', { name: /deactivate/i }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByText('Last active administrator')).toBeTruthy();
  });

  it('handles deactivate flow: cancel does nothing, confirm sends { isActive: false }, refetches and announces', async () => {
    const updateSpy = vi.spyOn(client, 'updateUserStatus').mockResolvedValue({
      success: true,
      user: { ...otherActiveAdmin, isActive: false },
    });

    render(
      <UserStatusControl
        user={otherActiveAdmin}
        isSelf={false}
        isLastActiveAdmin={false}
        onStatusUpdated={onStatusUpdatedMock}
        announce={announceMock}
      />,
    );

    const deactivateBtn = screen.getByRole('button', { name: /^deactivate$/i });
    fireEvent.click(deactivateBtn);

    // Dialog should be open
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Are you sure you want to deactivate Secondary Admin/)).toBeTruthy();
    expect(screen.getByText(/They are signed out everywhere immediately\./)).toBeTruthy();

    // Cancel
    const cancelBtn = screen.getByRole('button', { name: /^cancel$/i });
    fireEvent.click(cancelBtn);
    expect(updateSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();

    // Reopen and confirm
    fireEvent.click(deactivateBtn);
    const dialogConfirmBtns = screen.getAllByRole('button', { name: /^deactivate$/i });
    const dialogBtn = dialogConfirmBtns[dialogConfirmBtns.length - 1];
    fireEvent.click(dialogBtn!);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d2', { isActive: false });
    });
    expect(onStatusUpdatedMock).toHaveBeenCalledTimes(1);
    expect(announceMock).toHaveBeenCalledWith('Secondary Admin deactivated');
  });

  it('handles reactivate flow: confirm sends { isActive: true }, refetches and announces', async () => {
    const updateSpy = vi.spyOn(client, 'updateUserStatus').mockResolvedValue({
      success: true,
      user: { ...inactiveEditor, isActive: true },
    });

    render(
      <UserStatusControl
        user={inactiveEditor}
        isSelf={false}
        isLastActiveAdmin={false}
        onStatusUpdated={onStatusUpdatedMock}
        announce={announceMock}
      />,
    );

    const reactivateBtn = screen.getByRole('button', { name: /^reactivate$/i });
    fireEvent.click(reactivateBtn);

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(/Are you sure you want to reactivate Staff Editor/)).toBeTruthy();
    expect(screen.getByText(/They can sign in again with their existing credentials\./)).toBeTruthy();

    const dialogBtns = screen.getAllByRole('button', { name: /^reactivate$/i });
    const confirmBtn = dialogBtns[dialogBtns.length - 1];
    fireEvent.click(confirmBtn!);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('64f1a2b3c4d5e6f7a8b9c0d3', { isActive: true });
    });
    expect(onStatusUpdatedMock).toHaveBeenCalledTimes(1);
    expect(announceMock).toHaveBeenCalledWith('Staff Editor reactivated');
  });
});
