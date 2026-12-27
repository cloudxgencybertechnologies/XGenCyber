import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TeamMemberModal } from '../pages/team/TeamMemberModal.js';
import { TeamPage } from '../pages/TeamPage.js';
import type { TeamMember } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Team Concurrency, Edge Cases & Delete Flow (ITEM G, D7-D9)', () => {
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

  describe('409 Conflict Handling', () => {
    it('displays conflict alert, allows Keep editing, and never auto-overwrites', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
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
      globalThis.fetch = mockFetch;

      render(
        <TeamMemberModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          member={mockMember}
        />,
      );

      const saveBtn = screen.getByRole('button', { name: /Save changes/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(
          screen.getByText('This team member was changed by someone else.'),
        ).toBeTruthy();
      });

      expect(screen.getByRole('button', { name: /Reload latest/i })).toBeTruthy();
      const keepEditingBtn = screen.getByRole('button', { name: /Keep editing/i });
      expect(keepEditingBtn).toBeTruthy();

      // Click Keep editing: alert is dismissed, input remains intact
      fireEvent.click(keepEditingBtn);
      expect(
        screen.queryByText('This team member was changed by someone else.'),
      ).toBeNull();
    });
  });

  describe('404 Not Found Handling', () => {
    it('displays not found alert on edit', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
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
      globalThis.fetch = mockFetch;

      render(
        <TeamMemberModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          member={mockMember}
        />,
      );

      const saveBtn = screen.getByRole('button', { name: /Save changes/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(screen.getByText('This team member no longer exists.')).toBeTruthy();
      });
    });
  });

  describe('429 Rate Limit Handling', () => {
    it('shows retry countdown ONLY when retryAfterSeconds is present', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'RATE_LIMITED',
              message: 'Too many requests',
            },
          }),
          {
            status: 429,
            headers: {
              'Content-Type': 'application/json',
              'Retry-After': '15',
            },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      render(
        <TeamMemberModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          member={mockMember}
        />,
      );

      const saveBtn = screen.getByRole('button', { name: /Save changes/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(
          screen.getByText(/Too many requests\. Try again in 15 seconds\./i),
        ).toBeTruthy();
      });
    });

    it('shows generic wait message without seconds when retryAfterSeconds is absent', async () => {
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: 'RATE_LIMITED',
              message: 'Too many requests',
            },
          }),
          {
            status: 429,
            headers: {
              'Content-Type': 'application/json',
            },
          },
        ),
      );
      globalThis.fetch = mockFetch;

      render(
        <TeamMemberModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          member={mockMember}
        />,
      );

      const saveBtn = screen.getByRole('button', { name: /Save changes/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(
          screen.getByText(/Too many requests\. Please wait a moment and try again\./i),
        ).toBeTruthy();
      });
    });
  });

  describe('Dirty Tracking & Modal Discard Flow', () => {
    it('prompts confirmation when closing modal with unsaved edits', async () => {
      const handleClose = vi.fn();
      render(
        <TeamMemberModal
          isOpen={true}
          onClose={handleClose}
          onSuccess={vi.fn()}
          member={mockMember}
        />,
      );

      const nameInput = screen.getByLabelText(/Name/i);
      fireEvent.change(nameInput, { target: { value: 'Alice Edited' } });

      const cancelBtn = screen.getByRole('button', { name: /^Cancel$/i });
      fireEvent.click(cancelBtn);

      // Confirm dialog appears
      expect(screen.getByText('Discard unsaved changes?')).toBeTruthy();
      expect(handleClose).not.toHaveBeenCalled();

      // Click Keep editing
      const keepBtn = screen.getByRole('button', { name: /Keep editing/i });
      fireEvent.click(keepBtn);
      expect(screen.queryByText('Discard unsaved changes?')).toBeNull();
      expect(handleClose).not.toHaveBeenCalled();

      // Click Cancel again and Discard changes
      fireEvent.click(cancelBtn);
      const discardBtn = screen.getByRole('button', { name: /Discard changes/i });
      fireEvent.click(discardBtn);
      expect(handleClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('Delete Flow with Confirmation & Live Announcement', () => {
    it('prompts confirmation with member name, sends DELETE with revision, and announces', async () => {
      const mockFetch = vi
        .fn()
        // 1. Initial list load
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ data: [mockMember] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        // 2. DELETE call
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ success: true }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
        // 3. List reload
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ data: [] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      globalThis.fetch = mockFetch;

      render(<TeamPage />);

      await waitFor(() => {
        expect(screen.getByText('Alice Smith')).toBeTruthy();
      });

      const deleteBtn = screen.getByRole('button', { name: /Delete Alice Smith/i });
      fireEvent.click(deleteBtn);

      // Dialog shows member name
      expect(
        screen.getByText(/Are you sure you want to delete Alice Smith\?/i),
      ).toBeTruthy();

      const confirmBtn = screen.getByRole('button', { name: /^Delete$/i });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        const deleteCall = mockFetch.mock.calls.find(
          (c) => (c[1] as RequestInit)?.method === 'DELETE',
        );
        expect(deleteCall).toBeTruthy();
        expect(deleteCall?.[0]).toBe('/api/v1/admin/team/64f1a2b3c4d5e6f7a8b9c0d1');
        expect(
          ((deleteCall?.[1] as RequestInit).headers as Record<string, string>)[
            'If-Match'
          ],
        ).toBe('"2"');
      });

      // Live announcement
      await waitFor(() => {
        const liveRegion = document.querySelector('[aria-live="polite"]');
        expect(liveRegion?.textContent).toContain('Team member Alice Smith deleted');
      });
    });
  });
});
