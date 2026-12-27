import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SettingsEditorPage } from '../pages/SettingsEditorPage.js';
import * as clientModule from '../api/client.js';
import { ApiError } from '../api/client.js';

describe('Settings Concurrency & Dirty Tracking (ITEM G, D8, D9, D10)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('409 Conflict flow: displays alert, preserves edits, confirms reload when dirty, and fetches latest', async () => {
    vi.spyOn(clientModule, 'getSetting')
      .mockResolvedValueOnce({
        status: 'found',
        data: { key: 'site.contact', value: { email: 'v1@example.com' }, revision: 1 } as unknown as clientModule.SettingItem,
        etag: 1,
      })
      .mockResolvedValueOnce({
        status: 'found',
        data: { key: 'site.contact', value: { email: 'v2-by-other@example.com' }, revision: 2 } as unknown as clientModule.SettingItem,
        etag: 2,
      });

    vi.spyOn(clientModule, 'updateSetting').mockRejectedValueOnce(
      new ApiError({ status: 409, code: 'CONFLICT', message: 'Document revision mismatch' }),
    );

    render(
      <MemoryRouter initialEntries={['/settings/site.contact']}>
        <Routes>
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('v1@example.com')).toBeTruthy();
    });

    // Make local edit
    const emailInput = screen.getByLabelText(/Email/i);
    fireEvent.change(emailInput, { target: { value: 'my-unsaved-edit@example.com' } });

    // Submit -> triggers 409
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(screen.getByText(/This setting was changed by someone else/i)).toBeTruthy();
    });

    // User's edit is preserved in the input
    expect(screen.getByDisplayValue('my-unsaved-edit@example.com')).toBeTruthy();

    // Click "Reload latest" -> since form is dirty, prompts confirmation
    const reloadBtn = screen.getByRole('button', { name: /Reload latest/i });
    fireEvent.click(reloadBtn);

    expect(await screen.findByRole('heading', { level: 2, name: 'Discard Local Edits?' })).toBeTruthy();

    // Confirm discard & reload
    const confirmDiscardBtn = screen.getByRole('button', { name: 'Discard & Reload' });
    fireEvent.click(confirmDiscardBtn);

    // Form is updated with latest version from server
    await waitFor(() => {
      expect(screen.getByDisplayValue('v2-by-other@example.com')).toBeTruthy();
      expect(screen.getByText(/Revision: 2/i)).toBeTruthy();
      expect(screen.queryByText(/This setting was changed by someone else/i)).toBeNull();
    });
  });

  it('429 Rate limit flow: displays countdown when retryAfterSeconds is present', async () => {
    vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
      status: 'found',
      data: { key: 'site.contact', value: { email: 'admin@example.com' }, revision: 1 } as unknown as clientModule.SettingItem,
      etag: 1,
    });

    vi.spyOn(clientModule, 'updateSetting').mockRejectedValueOnce(
      new ApiError({ status: 429, code: 'RATE_LIMITED', message: 'Too many requests', retryAfterSeconds: 8 }),
    );

    render(
      <MemoryRouter initialEntries={['/settings/site.contact']}>
        <Routes>
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('admin@example.com')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'edited@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Too many requests\. Try again in 8 seconds/i)).toBeTruthy();
    });
  });

  it('429 Rate limit flow: displays generic message when retryAfterSeconds is absent', async () => {
    vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
      status: 'found',
      data: { key: 'site.contact', value: { email: 'admin@example.com' }, revision: 1 } as unknown as clientModule.SettingItem,
      etag: 1,
    });

    vi.spyOn(clientModule, 'updateSetting').mockRejectedValueOnce(
      new ApiError({ status: 429, code: 'RATE_LIMITED', message: 'Too many requests' }),
    );

    render(
      <MemoryRouter initialEntries={['/settings/site.contact']}>
        <Routes>
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('admin@example.com')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'edited@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Too many requests\. Try again later\./i)).toBeTruthy();
    });
  });

  it('428 Precondition Required flow: displays error guidance', async () => {
    vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
      status: 'found',
      data: { key: 'site.contact', value: { email: 'admin@example.com' }, revision: 1 } as unknown as clientModule.SettingItem,
      etag: 1,
    });

    vi.spyOn(clientModule, 'updateSetting').mockRejectedValueOnce(
      new ApiError({ status: 428, code: 'PRECONDITION_REQUIRED', message: 'If-Match header is required' }),
    );

    render(
      <MemoryRouter initialEntries={['/settings/site.contact']}>
        <Routes>
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('admin@example.com')).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'edited@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Precondition Required: The setting was modified/i)).toBeTruthy();
    });
  });

  it('dirty navigation: warns when navigating away with unsaved changes', async () => {
    vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
      status: 'found',
      data: { key: 'site.contact', value: { email: 'initial@example.com' }, revision: 1 } as unknown as clientModule.SettingItem,
      etag: 1,
    });

    render(
      <MemoryRouter initialEntries={['/settings/site.contact']}>
        <Routes>
          <Route path="/settings" element={<div>Settings List Screen</div>} />
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('initial@example.com')).toBeTruthy();
    });

    // Make dirty
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'dirty@example.com' } });

    // Click "Back to settings"
    const backBtn = screen.getByRole('button', { name: /Back to settings/i });
    fireEvent.click(backBtn);

    // Dialog appears
    expect(await screen.findByRole('heading', { level: 2, name: 'Unsaved Changes' })).toBeTruthy();
    expect(screen.queryByText('Settings List Screen')).toBeNull();

    // Click "Leave page"
    fireEvent.click(screen.getByRole('button', { name: 'Leave page' }));

    // Now transitioned to /settings
    await waitFor(() => {
      expect(screen.getByText('Settings List Screen')).toBeTruthy();
    });
  });

  it('safety: never logs setting values to console during save', async () => {
    const logSpy = vi.spyOn(console, 'log');
    const infoSpy = vi.spyOn(console, 'info');
    const warnSpy = vi.spyOn(console, 'warn');
    const errSpy = vi.spyOn(console, 'error');

    vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
      status: 'found',
      data: { key: 'site.contact', value: { email: 'secret-email@example.com' }, revision: 1 } as unknown as clientModule.SettingItem,
      etag: 1,
    });

    vi.spyOn(clientModule, 'updateSetting').mockResolvedValue({
      data: { key: 'site.contact', value: { email: 'secret-email@example.com' }, revision: 2 },
      revision: 2,
      etag: 2,
    });

    render(
      <MemoryRouter initialEntries={['/settings/site.contact']}>
        <Routes>
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('secret-email@example.com')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Revision: 2/i)).toBeTruthy();
    });

    const allConsoleCalls = [...logSpy.mock.calls, ...infoSpy.mock.calls, ...warnSpy.mock.calls, ...errSpy.mock.calls];
    const leaked = allConsoleCalls.some((call) =>
      call.some((arg) => typeof arg === 'string' && arg.includes('secret-email@example.com')),
    );
    expect(leaked).toBe(false);
  });
});
