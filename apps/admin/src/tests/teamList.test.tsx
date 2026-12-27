import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { TeamPage } from '../pages/TeamPage.js';

describe('TeamPage & List View (ITEM E, D4)', () => {
  const originalFetch = globalThis.fetch;

  const mockTeamMembers = [
    {
      id: '64f1a2b3c4d5e6f7a8b9c0d1',
      name: 'Alice Smith',
      roleTitle: 'Principal Security Consultant',
      bio: 'Bio of Alice',
      credentials: ['CISSP', 'OSCP'],
      initials: 'AS',
      order: 1,
      status: 'published',
      revision: 3,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
    {
      id: '64f1a2b3c4d5e6f7a8b9c0d2',
      name: 'Bob Jones',
      roleTitle: 'Lead AI Engineer',
      bio: 'Bio of Bob',
      credentials: [],
      initials: 'BJ',
      order: 2,
      status: 'draft',
      revision: 0,
      createdAt: '2026-01-03T00:00:00.000Z',
      updatedAt: '2026-01-03T00:00:00.000Z',
    },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('renders table with columns, scope, caption, and note', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ data: mockTeamMembers }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = mockFetch;

    render(
      <BrowserRouter>
        <TeamPage />
      </BrowserRouter>,
    );

    // Note above table
    expect(
      screen.getByText(
        'Only Published members appear on the public Company page. Order is a number, lower shows first.',
      ),
    ).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText('Alice Smith')).toBeTruthy();
    });

    // Check initials badges
    expect(screen.getByText('AS')).toBeTruthy();
    expect(screen.getByText('BJ')).toBeTruthy();

    // Check roles
    expect(screen.getByText('Principal Security Consultant')).toBeTruthy();
    expect(screen.getByText('Lead AI Engineer')).toBeTruthy();

    // Check status text
    expect(screen.getByText('Published')).toBeTruthy();
    expect(screen.getByText('Draft')).toBeTruthy();

    // Check table semantics
    const table = screen.getByRole('table');
    expect(table).toBeTruthy();
    const headers = screen.getAllByRole('columnheader');
    expect(headers.length).toBeGreaterThanOrEqual(7);
    for (const th of headers) {
      expect(th.getAttribute('scope')).toBe('col');
    }
  });

  it('renders empty state when there are no team members', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ data: [] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = mockFetch;

    render(
      <BrowserRouter>
        <TeamPage />
      </BrowserRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('No team members yet')).toBeTruthy();
    });
  });

  it('renders error state and retry button on fetch failure', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { code: 'INTERNAL_ERROR', message: 'Failed to load team' } }),
        { status: 500, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    globalThis.fetch = mockFetch;

    render(
      <BrowserRouter>
        <TeamPage />
      </BrowserRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Failed to load team/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /retry/i })).toBeTruthy();
    });
  });
});
