import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SettingsListPage } from '../pages/SettingsListPage.js';
import { SettingsEditorPage } from '../pages/SettingsEditorPage.js';
import * as clientModule from '../api/client.js';

describe('Settings End-to-End Navigation & Flow (ITEM H, D2, D3, D4)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('navigates from Settings list to editor, updates setting, and returns to list', async () => {
    let contactRevision = 1;
    let contactValue = { email: 'info@example.com', hours: 'Mon-Fri 9am-5pm' };

    vi.spyOn(clientModule, 'getSetting').mockImplementation(async (key) => {
      if (key === 'site.contact') {
        return {
          status: 'found',
          data: {
            key: 'site.contact',
            value: contactValue,
            revision: contactRevision,
          } as unknown as clientModule.SettingItem,
          etag: contactRevision,
        };
      }
      return { status: 'missing', data: null, etag: null };
    });

    vi.spyOn(clientModule, 'updateSetting').mockImplementation(async (_key, payload, revision) => {
      contactRevision = (revision ?? 0) + 1;
      contactValue = payload as { email: string; hours: string };
      return {
        data: {
          key: 'site.contact',
          value: contactValue,
          revision: contactRevision,
        } as unknown as clientModule.SettingItem,
        revision: contactRevision,
        etag: contactRevision,
      };
    });

    render(
      <MemoryRouter initialEntries={['/settings']}>
        <Routes>
          <Route path="/settings" element={<SettingsListPage />} />
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    // List displays site.contact as Configured with revision 1
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Content Settings' })).toBeTruthy();
    });

    await waitFor(() => {
      expect(screen.getByText('Configured')).toBeTruthy();
      expect(screen.getByText('1')).toBeTruthy();
    });

    // Click Edit on site.contact
    const editLink = screen.getByRole('link', { name: /Edit site\.contact/i });
    fireEvent.click(editLink);

    // Editor renders
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Contact & Support/i })).toBeTruthy();
      expect(screen.getByDisplayValue('info@example.com')).toBeTruthy();
    });

    // Update field
    const hoursInput = screen.getByLabelText(/Business Hours/i);
    fireEvent.change(hoursInput, { target: { value: 'Mon-Fri 8am-4pm' } });

    // Save
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Revision: 2/i)).toBeTruthy();
      expect(screen.getByRole('status', { name: 'Setting saved successfully' })).toBeTruthy();
    });

    // Navigate back to settings
    fireEvent.click(screen.getByRole('button', { name: /Back to settings/i }));

    // List page reflects updated revision
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Content Settings' })).toBeTruthy();
      expect(screen.getByText('2')).toBeTruthy();
    });
  });

  it('invalid :key in route shows Not Found state with Back link', async () => {
    render(
      <MemoryRouter initialEntries={['/settings/unknown.invalidKey']}>
        <Routes>
          <Route path="/settings" element={<div>Settings List Screen</div>} />
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Setting Not Found' })).toBeTruthy();
      expect(screen.getByText(/is not a valid setting key/i)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('link', { name: /Back to settings/i }));

    await waitFor(() => {
      expect(screen.getByText('Settings List Screen')).toBeTruthy();
    });
  });
});
