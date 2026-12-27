import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { TeamPage } from '../pages/TeamPage.js';
import type { TeamMember } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Team Fixes M8e-2.1 (ITEM B)', () => {
  const originalFetch = globalThis.fetch;

  const mockMember: TeamMember = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    name: 'Alice Smith',
    roleTitle: 'Principal Security Consultant',
    bio: 'Experienced penetration tester.',
    credentials: ['CISSP'],
    initials: 'AS',
    order: 1,
    status: 'draft',
    revision: 2,
  };

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('409 Reload latest asks for confirmation when dirty, closes modal and refetches list', async () => {
    let listFetchCount = 0;
    const mockFetch = vi.fn().mockImplementation((url: string | URL, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/admin/team') && (!init || !init.method || init.method === 'GET')) {
        listFetchCount++;
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: [mockMember] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (init?.method === 'PATCH') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: {
                code: 'CONFLICT',
                message: 'Document revision mismatch',
              },
            }),
            { status: 409, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${urlStr}`));
    });

    globalThis.fetch = mockFetch;

    render(<TeamPage />);

    expect(await screen.findByText('Alice Smith')).toBeTruthy();
    expect(listFetchCount).toBe(1);

    // Open edit
    fireEvent.click(screen.getByRole('button', { name: /edit alice smith/i }));
    expect(await screen.findByRole('dialog')).toBeTruthy();

    // Make dirty edit
    const nameInput = screen.getByLabelText(/^name/i);
    fireEvent.change(nameInput, { target: { value: 'Alice Changed' } });

    // Submit edit
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    // 409 Conflict alert appears
    expect(
      await screen.findByText(/this team member was changed by someone else/i),
    ).toBeTruthy();

    // Click "Reload latest"
    const reloadBtn = screen.getByRole('button', { name: /reload latest/i });
    fireEvent.click(reloadBtn);

    // Because form is dirty, discard confirm dialog must appear
    const discardDialog = await screen.findByRole('dialog', { name: /discard/i });
    expect(discardDialog).toBeTruthy();

    // Confirm discard
    const confirmBtn = within(discardDialog).getByRole('button', { name: /discard/i });
    fireEvent.click(confirmBtn);

    // Modal closes and list is refetched
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(listFetchCount).toBe(2);
    });
  });

  it('404 on edit shows "This team member no longer exists" and refreshes the list', async () => {
    let listFetchCount = 0;
    const mockFetch = vi.fn().mockImplementation((url: string | URL, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/admin/team') && (!init || !init.method || init.method === 'GET')) {
        listFetchCount++;
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: [mockMember] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (init?.method === 'PATCH') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: {
                code: 'NOT_FOUND',
                message: 'Team member not found',
              },
            }),
            { status: 404, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${urlStr}`));
    });

    globalThis.fetch = mockFetch;

    render(<TeamPage />);

    expect(await screen.findByText('Alice Smith')).toBeTruthy();
    expect(listFetchCount).toBe(1);

    // Open edit
    fireEvent.click(screen.getByRole('button', { name: /edit alice smith/i }));
    expect(await screen.findByRole('dialog')).toBeTruthy();

    // Submit edit
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    // Shows "This team member no longer exists" and list is refreshed
    expect(await screen.findByText(/this team member no longer exists/i)).toBeTruthy();
    await waitFor(() => {
      expect(listFetchCount).toBe(2);
    });
  });

  it('reopening New after Cancel shows an empty form with no dirty state', async () => {
    const mockFetch = vi.fn().mockImplementation(() => {
      return Promise.resolve(
        new Response(
          JSON.stringify({ data: [] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    });
    globalThis.fetch = mockFetch;

    render(<TeamPage />);

    expect(await screen.findByText(/no team members yet/i)).toBeTruthy();

    // Click "New team member"
    fireEvent.click(screen.getAllByRole('button', { name: /new team member/i })[0]!);
    const dialog1 = await screen.findByRole('dialog');
    expect(dialog1).toBeTruthy();

    // Type dirty input
    const nameInput1 = screen.getByLabelText(/^name/i);
    fireEvent.change(nameInput1, { target: { value: 'Ghost User' } });

    // Click Cancel
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));

    // Confirm discard
    const discardDialog = await screen.findByRole('dialog', { name: /discard/i });
    expect(discardDialog).toBeTruthy();
    fireEvent.click(within(discardDialog).getByRole('button', { name: /discard/i }));

    // Modal closed
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // Reopen New team member
    fireEvent.click(screen.getAllByRole('button', { name: /new team member/i })[0]!);
    const dialog2 = await screen.findByRole('dialog');
    expect(dialog2).toBeTruthy();

    // Name field must be completely empty!
    const nameInput2 = screen.getByLabelText(/^name/i) as HTMLInputElement;
    expect(nameInput2.value).toBe('');
  });
});
