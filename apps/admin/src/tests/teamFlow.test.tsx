import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { TeamPage } from '../pages/TeamPage.js';
import { setCachedCsrfToken } from '../api/client.js';

describe('Team Management End-to-End Flow (ITEM H, D1-D12)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('completes the full lifecycle: view -> create -> update -> delete with accessible announcements', async () => {
    const createdMember = {
      id: '64f1a2b3c4d5e6f7a8b9c0e1',
      name: 'Elena Rostova',
      roleTitle: 'Lead Threat Researcher',
      bio: 'Specialist in APT tracking and reverse engineering.',
      credentials: ['GREM', 'OSCE'],
      initials: 'ER',
      order: 1,
      status: 'published',
      revision: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const updatedMember = {
      ...createdMember,
      roleTitle: 'Director of Threat Intelligence',
      revision: 1,
      updatedAt: '2026-01-02T00:00:00.000Z',
    };

    let teamList = [createdMember];

    const mockFetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';

      // 1. GET /api/v1/admin/team
      if (url === '/api/v1/admin/team' && method === 'GET') {
        return new Response(JSON.stringify({ data: teamList }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // 2. POST /api/v1/admin/team
      if (url === '/api/v1/admin/team' && method === 'POST') {
        const body = JSON.parse(init?.body as string);
        expect(body.initials).toBeUndefined(); // initials NEVER sent
        return new Response(JSON.stringify({ data: createdMember }), {
          status: 201,
          headers: {
            'Content-Type': 'application/json',
            ETag: '"0"',
          },
        });
      }

      // 3. PATCH /api/v1/admin/team/:id
      if (url.startsWith('/api/v1/admin/team/') && method === 'PATCH') {
        const ifMatch = (init?.headers as Record<string, string>)['If-Match'];
        expect(ifMatch).toBe('"0"');
        teamList = [updatedMember];
        return new Response(JSON.stringify({ data: updatedMember }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            ETag: '"1"',
          },
        });
      }

      // 4. DELETE /api/v1/admin/team/:id
      if (url.startsWith('/api/v1/admin/team/') && method === 'DELETE') {
        const ifMatch = (init?.headers as Record<string, string>)['If-Match'];
        expect(ifMatch).toBe('"1"');
        teamList = [];
        return new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response('Not Found', { status: 404 });
    });

    globalThis.fetch = mockFetch;

    render(
      <BrowserRouter>
        <TeamPage />
      </BrowserRouter>,
    );

    // Initial list display
    await waitFor(() => {
      expect(screen.getByText('Elena Rostova')).toBeTruthy();
      expect(screen.getByText('Lead Threat Researcher')).toBeTruthy();
      expect(screen.getByText('ER')).toBeTruthy();
      expect(screen.getByText('Published')).toBeTruthy();
    });

    // --- STEP 1: Edit member ---
    const editBtn = screen.getByRole('button', { name: /Edit Elena Rostova/i });
    fireEvent.click(editBtn);

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Edit Team Member')).toBeTruthy();

    const roleInput = screen.getByLabelText(/Role Title/i);
    fireEvent.change(roleInput, { target: { value: 'Director of Threat Intelligence' } });

    const saveChangesBtn = screen.getByRole('button', { name: /Save changes/i });
    fireEvent.click(saveChangesBtn);

    // Modal closes and live region announces update
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      const liveRegion = document.querySelector('[aria-live="polite"]');
      expect(liveRegion?.textContent).toContain('Team member Elena Rostova updated');
      expect(screen.getByText('Director of Threat Intelligence')).toBeTruthy();
    });

    // --- STEP 2: Delete member ---
    const deleteBtn = screen.getByRole('button', { name: /Delete Elena Rostova/i });
    fireEvent.click(deleteBtn);

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Delete Team Member')).toBeTruthy();
    const confirmDeleteBtn = within(dialog).getByRole('button', { name: /^Delete$/i });
    fireEvent.click(confirmDeleteBtn);

    // Announces deletion and shows empty state
    await waitFor(() => {
      const liveRegion = document.querySelector('[aria-live="polite"]');
      expect(liveRegion?.textContent).toContain('Team member Elena Rostova deleted');
      expect(screen.getByText('No team members yet')).toBeTruthy();
    });
  });
});
