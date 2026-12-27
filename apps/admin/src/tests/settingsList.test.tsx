import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SettingsListPage } from '../pages/SettingsListPage.js';
import { SettingsEditorPage } from '../pages/SettingsEditorPage.js';
import * as clientModule from '../api/client.js';

describe('SettingsListPage (ITEM C, D2, D3)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders table structure with caption, th scope, overflow wrapper, and all 7 setting rows', async () => {
    vi.spyOn(clientModule, 'getSetting').mockImplementation(async (key) => {
      if (key === 'site.contact') {
        return {
          status: 'found',
          data: {
            key,
            value: { email: 'admin@example.com' },
            revision: 3,
            createdAt: new Date('2026-10-14T00:00:00Z'),
            updatedAt: new Date('2026-10-14T01:00:00Z'),
          },
          etag: 3,
        };
      }
      return { status: 'missing', data: null, etag: null };
    });

    render(
      <MemoryRouter initialEntries={['/settings']}>
        <Routes>
          <Route path="/settings" element={<SettingsListPage />} />
        </Routes>
      </MemoryRouter>,
    );

    // Caption and columns
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Content Settings' })).toBeTruthy();
    });

    const table = screen.getByRole('table');
    expect(table).toBeTruthy();
    expect(table.querySelector('caption')).toBeTruthy();

    const headers = screen.getAllByRole('columnheader');
    expect(headers.length).toBe(5);
    headers.forEach((h) => {
      expect(h.getAttribute('scope')).toBe('col');
    });

    // Check human labels and keys
    expect(screen.getByText('Contact & Support')).toBeTruthy();
    expect(screen.getByText('site.contact')).toBeTruthy();
    expect(screen.getByText('Homepage Hero Banner')).toBeTruthy();
    expect(screen.getByText('home.hero')).toBeTruthy();
    expect(screen.getByText('Company Story & Facts')).toBeTruthy();
    expect(screen.getByText('company.story')).toBeTruthy();

    // Check status badges
    expect(screen.getByText('Configured')).toBeTruthy();
    const notSetBadges = screen.getAllByText('Not set');
    expect(notSetBadges.length).toBe(6);

    // Action links
    const editLink = screen.getByRole('link', { name: /Edit site\.contact/i });
    expect(editLink.getAttribute('href')).toBe('/settings/site.contact');

    const createHeroLink = screen.getByRole('link', { name: /Create home\.hero/i });
    expect(createHeroLink.getAttribute('href')).toBe('/settings/home.hero');
  });

  it('handles distinct statuses: Configured, Not set, Needs repair, and Failed to load in parallel without breaking other rows', async () => {
    vi.spyOn(clientModule, 'getSetting').mockImplementation(async (key) => {
      if (key === 'site.contact') {
        return {
          status: 'found',
          data: {
            key,
            value: { email: 'test@example.com' },
            revision: 1,
          },
          etag: 1,
        };
      }
      if (key === 'site.social') {
        return { status: 'missing', data: null, etag: null };
      }
      if (key === 'site.notifications') {
        return {
          status: 'found',
          data: {
            key,
            value: { invalidPayload: true },
            revision: 5,
            corrupted: true,
          },
          etag: 5,
        };
      }
      if (key === 'home.hero') {
        throw new Error('Network timeout');
      }
      return { status: 'missing', data: null, etag: null };
    });

    render(
      <MemoryRouter initialEntries={['/settings']}>
        <Routes>
          <Route path="/settings" element={<SettingsListPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Configured')).toBeTruthy();
    });

    // Verify all 4 statuses render concurrently
    expect(screen.getByText('Configured')).toBeTruthy();
    expect(screen.getAllByText('Not set').length).toBe(4);
    expect(screen.getByText('Needs repair')).toBeTruthy();
    expect(screen.getByText('Failed to load')).toBeTruthy();

    // Needs repair shows revision 5 and Edit link
    const repairRow = screen.getByText('site.notifications').closest('tr');
    expect(repairRow?.textContent).toContain('5');
    expect(screen.getByRole('link', { name: /Edit site\.notifications/i })).toBeTruthy();

    // Failed to load shows Retry button
    const retryBtn = screen.getByRole('button', { name: /Retry loading home\.hero/i });
    expect(retryBtn).toBeTruthy();
  });

  it('allows retrying a failed row individually and updates to Configured', async () => {
    let homeHeroAttempts = 0;
    vi.spyOn(clientModule, 'getSetting').mockImplementation(async (key) => {
      if (key === 'home.hero') {
        homeHeroAttempts++;
        if (homeHeroAttempts === 1) {
          throw new Error('Temporary failure');
        }
        return {
          status: 'found',
          data: {
            key,
            value: { label: 'Security' },
            revision: 2,
          },
          etag: 2,
        };
      }
      return { status: 'missing', data: null, etag: null };
    });

    render(
      <MemoryRouter initialEntries={['/settings']}>
        <Routes>
          <Route path="/settings" element={<SettingsListPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Failed to load')).toBeTruthy();
    });

    const retryBtn = screen.getByRole('button', { name: /Retry loading home\.hero/i });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.queryByText('Failed to load')).toBeNull();
      const heroRow = screen.getByText('home.hero').closest('tr');
      expect(heroRow?.textContent).toContain('Configured');
      expect(heroRow?.textContent).toContain('2');
    });
  });

  it('renders Not found state when navigated to invalid setting key', async () => {
    render(
      <MemoryRouter initialEntries={['/settings/invalid-key']}>
        <Routes>
          <Route path="/settings" element={<SettingsListPage />} />
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { level: 2, name: 'Setting Not Found' })).toBeTruthy();
    expect(screen.getByText(/is not a valid setting key/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Back to settings/i })).toBeTruthy();
  });
});
