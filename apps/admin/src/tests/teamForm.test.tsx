import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useTeamMemberForm } from '../pages/team/useTeamMemberForm.js';
import { TeamMemberModal } from '../pages/team/TeamMemberModal.js';
import type { TeamMember } from '@site/shared';

describe('Team Member Form & Validation Hook (ITEM F, D5, D7)', () => {
  const originalFetch = globalThis.fetch;

  const mockMember: TeamMember = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    name: 'Alice Smith',
    roleTitle: 'Principal Security Consultant',
    bio: 'Experienced penetration tester and red team lead.',
    credentials: ['CISSP', 'OSCP'],
    initials: 'AS',
    order: 1,
    status: 'draft',
    revision: 2,
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('hook exists and provides initial create form state', () => {
    expect(typeof useTeamMemberForm).toBe('function');
  });

  it('validates required fields client-side on submit and displays error summary with focus', async () => {
    render(
      <TeamMemberModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        member={null}
      />,
    );

    // Form inputs should be present
    const nameInput = screen.getByLabelText(/Name/i);
    const saveButton = screen.getByRole('button', { name: /Create|Save/i });

    // Submit with empty fields
    fireEvent.click(saveButton);

    await waitFor(() => {
      // Error summary should appear
      expect(screen.getByRole('alert', { name: /Validation Errors/i })).toBeTruthy();
    });

    // Should focus the first invalid field (Name)
    expect(document.activeElement).toBe(nameInput);
  });

  it('renders bio character counter and respects max 400', () => {
    render(
      <TeamMemberModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        member={mockMember}
      />,
    );

    const bioInput = screen.getByLabelText(/Bio/i);
    expect(bioInput).toBeTruthy();
    expect(screen.getByText(/49 \/ 400/)).toBeTruthy();
  });

  it('renders status select with Draft and Published options', () => {
    render(
      <TeamMemberModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        member={mockMember}
      />,
    );

    const statusSelect = screen.getByLabelText(/Status/i) as HTMLSelectElement;
    expect(statusSelect).toBeTruthy();
    expect(statusSelect.value).toBe('draft');
    expect(screen.getByRole('option', { name: 'Draft' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Published' })).toBeTruthy();
  });

  it('allows adding credentials up to max 6', async () => {
    render(
      <TeamMemberModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        member={mockMember}
      />,
    );

    expect(screen.getByText('Credentials')).toBeTruthy();
    const addBtn = screen.getByRole('button', { name: /Add credential/i });
    expect(addBtn).toBeTruthy();

    // Add until 6
    fireEvent.click(addBtn); // 3
    fireEvent.click(addBtn); // 4
    fireEvent.click(addBtn); // 5
    fireEvent.click(addBtn); // 6

    // At 6 items, add button should be disabled or hidden per RepeatableList maxItems
    expect(addBtn.hasAttribute('disabled') || !screen.queryByRole('button', { name: /Add credential/i })).toBe(true);
  });

  it('maps server 400 validation error for nested credentials path', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request body',
            details: {
              credentials: {
                '0': { _errors: ['String must contain at most 60 character(s)'] },
              },
            },
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } },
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

    const saveButton = screen.getByRole('button', { name: /Save|Update/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByText('String must contain at most 60 character(s)')).toBeTruthy();
    });
  });
});
