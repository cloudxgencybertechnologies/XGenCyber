import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TeamPage } from '../pages/TeamPage.js';
import { TeamMemberModal } from '../pages/team/TeamMemberModal.js';
import type { TeamMember } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Team Missing Tests (ITEM C)', () => {
  const originalFetch = globalThis.fetch;

  const memberDraft: TeamMember = {
    id: '64f1a2b3c4d5e6f7a8b9c0d1',
    name: 'Alice Smith',
    roleTitle: 'Consultant',
    bio: 'Security researcher.',
    credentials: ['CISSP'],
    initials: 'AS',
    order: 1,
    status: 'draft',
    revision: 2,
  };

  const memberPublished: TeamMember = {
    id: '64f1a2b3c4d5e6f7a8b9c0d2',
    name: 'Bob Vance',
    roleTitle: 'Director',
    bio: 'AppSec lead.',
    credentials: ['OSCP', 'CEH'],
    initials: 'BV',
    order: 2,
    status: 'published',
    revision: 0,
  };

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('create sends the exact body with defaults and no initials', async () => {
    let capturedBody: Record<string, unknown> | null = null;
    let capturedMethod = '';

    const mockFetch = vi.fn().mockImplementation((url: string | URL, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/admin/team') && (!init || !init.method || init.method === 'GET')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (init?.method === 'POST') {
        capturedMethod = 'POST';
        capturedBody = JSON.parse(String(init.body));
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: '64f1a2b3c4d5e6f7a8b9c0d3',
                name: 'Carol Danvers',
                roleTitle: 'Security Lead',
                bio: 'Cloud security architect.',
                credentials: [],
                initials: 'CD',
                order: 0,
                status: 'draft',
                revision: 0,
              },
            }),
            { status: 201, headers: { 'Content-Type': 'application/json', ETag: '"0"' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${urlStr}`));
    });

    globalThis.fetch = mockFetch;

    render(<TeamPage />);
    expect(await screen.findByText(/no team members yet/i)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: /new team member/i })[0]!);
    expect(await screen.findByRole('dialog')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: 'Carol Danvers' } });
    fireEvent.change(screen.getByLabelText(/^role title/i), { target: { value: 'Security Lead' } });
    fireEvent.change(screen.getByLabelText(/^bio/i), { target: { value: 'Cloud security architect.' } });

    fireEvent.click(screen.getByRole('button', { name: /create member/i }));

    await waitFor(() => {
      expect(capturedMethod).toBe('POST');
    });

    expect(capturedBody).toEqual({
      name: 'Carol Danvers',
      roleTitle: 'Security Lead',
      bio: 'Cloud security architect.',
      credentials: [],
      order: 0,
      status: 'draft',
    });
    expect(capturedBody).not.toHaveProperty('initials');
  });

  it('edit sends PATCH with quoted If-Match and the exact body', async () => {
    let capturedIfMatch = '';
    let capturedBody: Record<string, unknown> | null = null;

    const mockFetch = vi.fn().mockImplementation((url: string | URL, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.includes('/api/v1/admin/team') && (!init || !init.method || init.method === 'GET')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [memberDraft] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }
      if (init?.method === 'PATCH') {
        const headers = init.headers as Record<string, string>;
        capturedIfMatch = headers['If-Match'] || '';
        capturedBody = JSON.parse(String(init.body));
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                ...memberDraft,
                roleTitle: 'Principal Consultant',
                revision: 3,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json', ETag: '"3"' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${urlStr}`));
    });

    globalThis.fetch = mockFetch;

    render(<TeamPage />);
    expect(await screen.findByText('Alice Smith')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /edit alice smith/i }));
    expect(await screen.findByRole('dialog')).toBeTruthy();

    const roleInput = screen.getByLabelText(/^role title/i);
    fireEvent.change(roleInput, { target: { value: 'Principal Consultant' } });

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(capturedIfMatch).toBe('"2"');
    });

    expect(capturedBody).toEqual({
      name: 'Alice Smith',
      roleTitle: 'Principal Consultant',
      bio: 'Security researcher.',
      credentials: ['CISSP'],
      order: 1,
      status: 'draft',
    });
  });

  it('credentials remove and move up/down', () => {
    render(
      <TeamMemberModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        member={{
          ...memberDraft,
          credentials: ['Alpha', 'Beta', 'Gamma'],
        }}
      />,
    );

    const inputs = screen.getAllByPlaceholderText(/e\.g\. CISSP/i) as HTMLInputElement[];
    expect(inputs).toHaveLength(3);
    expect(inputs[0]!.value).toBe('Alpha');
    expect(inputs[1]!.value).toBe('Beta');
    expect(inputs[2]!.value).toBe('Gamma');

    // Move "Beta" up (item 2)
    const moveBetaUp = screen.getByRole('button', { name: /move credential 2 up/i });
    fireEvent.click(moveBetaUp);

    const inputsAfterMove = screen.getAllByPlaceholderText(/e\.g\. CISSP/i) as HTMLInputElement[];
    expect(inputsAfterMove[0]!.value).toBe('Beta');
    expect(inputsAfterMove[1]!.value).toBe('Alpha');
    expect(inputsAfterMove[2]!.value).toBe('Gamma');

    // Remove "Alpha" (now item 2)
    const removeAlpha = screen.getByRole('button', { name: /remove credential 2/i });
    fireEvent.click(removeAlpha);

    const inputsAfterRemove = screen.getAllByPlaceholderText(/e\.g\. CISSP/i) as HTMLInputElement[];
    expect(inputsAfterRemove).toHaveLength(2);
    expect(inputsAfterRemove[0]!.value).toBe('Beta');
    expect(inputsAfterRemove[1]!.value).toBe('Gamma');
  });

  it('409 keeps the edits when "Keep editing" is chosen', async () => {
    const mockFetch = vi.fn().mockImplementation((_url: string | URL, init?: RequestInit) => {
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
      return Promise.reject(new Error('unhandled'));
    });
    globalThis.fetch = mockFetch;

    render(
      <TeamMemberModal
        isOpen={true}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        member={memberDraft}
      />,
    );

    const nameInput = screen.getByLabelText(/^name/i);
    fireEvent.change(nameInput, { target: { value: 'Alice Keeps Editing' } });

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(
      await screen.findByText(/this team member was changed by someone else/i),
    ).toBeTruthy();

    const keepEditingBtn = screen.getByRole('button', { name: /keep editing/i });
    fireEvent.click(keepEditingBtn);

    // Banner is dismissed, but modal stays and edited value is kept
    expect(
      screen.queryByText(/this team member was changed by someone else/i),
    ).toBeNull();
    expect((screen.getByLabelText(/^name/i) as HTMLInputElement).value).toBe('Alice Keeps Editing');
  });

  it('list renders status text (Draft/Published) and initials', async () => {
    const mockFetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ data: [memberDraft, memberPublished] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    globalThis.fetch = mockFetch;

    render(<TeamPage />);

    expect(await screen.findByText('Alice Smith')).toBeTruthy();
    expect(screen.getByText('Bob Vance')).toBeTruthy();

    // Verify status text
    expect(screen.getByText('Draft')).toBeTruthy();
    expect(screen.getByText('Published')).toBeTruthy();

    // Verify initials
    expect(screen.getByText('AS')).toBeTruthy();
    expect(screen.getByText('BV')).toBeTruthy();
  });
});
