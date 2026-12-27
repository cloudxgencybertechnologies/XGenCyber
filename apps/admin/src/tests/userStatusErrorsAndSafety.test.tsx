import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { UserStatusControl } from '../pages/users/UserStatusControl.js';
import { UsersTable } from '../pages/users/UsersTable.js';
import * as client from '../api/client.js';
import { ApiError } from '../api/client.js';

describe('UserStatus Errors and Safety (ITEM E, D4, D5, D7)', () => {
  const activeEditor = {
    id: '64f1a2b3c4d5e6f7a8b9c0d2',
    email: 'editor@example.com',
    name: 'Staff Editor',
    role: 'editor' as const,
    isActive: true,
    lastLoginAt: new Date('2026-10-17T10:00:00.000Z'),
    createdAt: new Date('2026-10-02T08:00:00.000Z'),
    updatedAt: new Date('2026-10-17T10:00:00.000Z'),
  };

  const xssUser = {
    id: '64f1a2b3c4d5e6f7a8b9c0d9',
    email: 'xss@example.com',
    name: '<script>alert("xss")</script>',
    role: 'editor' as const,
    isActive: true,
    lastLoginAt: null,
    createdAt: new Date('2026-10-01T08:00:00.000Z'),
    updatedAt: new Date('2026-10-01T08:00:00.000Z'),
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

  it('displays exact server 400 FORBIDDEN message when self-deactivation fails server guard', async () => {
    vi.spyOn(client, 'updateUserStatus').mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'FORBIDDEN',
        message: 'An administrator cannot deactivate their own account',
      }),
    );

    render(
      <UserStatusControl
        user={activeEditor}
        isSelf={false}
        isLastActiveAdmin={false}
        onStatusUpdated={onStatusUpdatedMock}
        announce={announceMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^deactivate$/i }));
    const dialogConfirmBtns = screen.getAllByRole('button', { name: /^deactivate$/i });
    fireEvent.click(dialogConfirmBtns[dialogConfirmBtns.length - 1]!);

    await waitFor(() => {
      expect(
        screen.getByText('An administrator cannot deactivate their own account'),
      ).toBeTruthy();
    });
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('displays exact server 409 CONFLICT message when last-admin deactivation fails server guard', async () => {
    vi.spyOn(client, 'updateUserStatus').mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'CONFLICT',
        message: 'Cannot deactivate the last active administrator',
      }),
    );

    render(
      <UserStatusControl
        user={activeEditor}
        isSelf={false}
        isLastActiveAdmin={false}
        onStatusUpdated={onStatusUpdatedMock}
        announce={announceMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^deactivate$/i }));
    const dialogConfirmBtns = screen.getAllByRole('button', { name: /^deactivate$/i });
    fireEvent.click(dialogConfirmBtns[dialogConfirmBtns.length - 1]!);

    await waitFor(() => {
      expect(
        screen.getByText('Cannot deactivate the last active administrator'),
      ).toBeTruthy();
    });
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('handles 404 NOT_FOUND: displays "This user no longer exists" and refreshes the list', async () => {
    vi.spyOn(client, 'updateUserStatus').mockRejectedValue(
      new ApiError({
        status: 404,
        code: 'NOT_FOUND',
        message: 'User not found',
      }),
    );

    render(
      <UserStatusControl
        user={activeEditor}
        isSelf={false}
        isLastActiveAdmin={false}
        onStatusUpdated={onStatusUpdatedMock}
        announce={announceMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^deactivate$/i }));
    const dialogConfirmBtns = screen.getAllByRole('button', { name: /^deactivate$/i });
    fireEvent.click(dialogConfirmBtns[dialogConfirmBtns.length - 1]!);

    await waitFor(() => {
      expect(screen.getByText('This user no longer exists')).toBeTruthy();
    });
    expect(onStatusUpdatedMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('handles 429 with retryAfterSeconds in UserStatusControl', async () => {
    vi.spyOn(client, 'updateUserStatus').mockRejectedValue(
      new ApiError({
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Too many requests',
        retryAfterSeconds: 30,
      }),
    );

    render(
      <UserStatusControl
        user={activeEditor}
        isSelf={false}
        isLastActiveAdmin={false}
        onStatusUpdated={onStatusUpdatedMock}
        announce={announceMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^deactivate$/i }));
    const dialogConfirmBtns = screen.getAllByRole('button', { name: /^deactivate$/i });
    fireEvent.click(dialogConfirmBtns[dialogConfirmBtns.length - 1]!);

    await waitFor(() => {
      expect(
        screen.getByText('Too many requests. Try again in 30 seconds.'),
      ).toBeTruthy();
    });
  });

  it('handles 429 without retryAfterSeconds in UserStatusControl', async () => {
    vi.spyOn(client, 'updateUserStatus').mockRejectedValue(
      new ApiError({
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Too many requests',
      }),
    );

    render(
      <UserStatusControl
        user={activeEditor}
        isSelf={false}
        isLastActiveAdmin={false}
        onStatusUpdated={onStatusUpdatedMock}
        announce={announceMock}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^deactivate$/i }));
    const dialogConfirmBtns = screen.getAllByRole('button', { name: /^deactivate$/i });
    fireEvent.click(dialogConfirmBtns[dialogConfirmBtns.length - 1]!);

    await waitFor(() => {
      expect(screen.getByText('Too many requests. Try again later.')).toBeTruthy();
    });
  });

  it('renders names containing HTML/script tags as literal text without execution (D5 XSS safety)', () => {
    render(
      <UsersTable
        users={[xssUser]}
        currentUserId="some-other-id"
      />,
    );

    // Literal script text should exist in document
    const textNode = screen.getByText('<script>alert("xss")</script>');
    expect(textNode).toBeTruthy();
    expect(textNode.tagName.toLowerCase()).not.toBe('script');
    // Ensure document does NOT contain an actual script element inserted by user input
    const scriptElements = document.querySelectorAll('script');
    scriptElements.forEach((el) => {
      expect(el.textContent).not.toContain('alert("xss")');
    });
  });
});
