import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SettingsEditorPage } from '../pages/SettingsEditorPage.js';
import * as clientModule from '../api/client.js';

describe('SettingsEditorPage Shell & Concurrency (ITEM D, D4, D8, D9, D10)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('missing setting (404): renders create state, submit sends PUT without If-Match', async () => {
    vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
      status: 'missing',
      data: null,
      etag: null,
    });

    const updateSpy = vi.spyOn(clientModule, 'updateSetting').mockResolvedValue({
      data: {
        key: 'site.contact',
        value: { email: 'created@example.com' },
        revision: 0,
      },
      revision: 0,
      etag: 0,
    });

    render(
      <MemoryRouter initialEntries={['/settings/site.contact']}>
        <Routes>
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    // Initial title and button
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Contact & Support/i })).toBeTruthy();
    });

    const saveButton = screen.getByRole('button', { name: /^Create$/i });
    expect(saveButton).toBeTruthy();
    expect(screen.getByText(/Not configured yet/i)).toBeTruthy();

    // Fill in required email and submit
    const emailInput = screen.getByLabelText(/Email/i);
    fireEvent.change(emailInput, { target: { value: 'created@example.com' } });

    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('site.contact', expect.objectContaining({ email: 'created@example.com' }), undefined);
    });

    // Check live region announcement and new button text
    await waitFor(() => {
      expect(screen.getByRole('status', { name: 'Setting saved successfully' })).toBeTruthy();
      expect(screen.getByText(/Revision: 0/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /^Save$/i })).toBeTruthy();
    });
  });

  it('existing setting: loads value, submit sends PUT with quoted If-Match revision', async () => {
    vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
      status: 'found',
      data: {
        key: 'site.contact',
        value: {
          email: 'existing@example.com',
          phone: '+1-555-0100',
        },
        revision: 2,
      },
      etag: 2,
    });

    const updateSpy = vi.spyOn(clientModule, 'updateSetting').mockResolvedValue({
      data: {
        key: 'site.contact',
        value: { email: 'existing@example.com', phone: '+1-555-0199' },
        revision: 3,
      },
      revision: 3,
      etag: 3,
    });

    render(
      <MemoryRouter initialEntries={['/settings/site.contact']}>
        <Routes>
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('existing@example.com')).toBeTruthy();
      expect(screen.getByDisplayValue('+1-555-0100')).toBeTruthy();
      expect(screen.getByText(/Revision: 2/i)).toBeTruthy();
    });

    const saveButton = screen.getByRole('button', { name: /^Save$/i });
    const phoneInput = screen.getByLabelText(/Phone/i);
    fireEvent.change(phoneInput, { target: { value: '+1-555-0199' } });

    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('site.contact', expect.objectContaining({ phone: '+1-555-0199' }), 2);
    });

    await waitFor(() => {
      expect(screen.getByText(/Revision: 3/i)).toBeTruthy();
    });
  });

  it('corrupted setting: displays repair alert, plain text pre of raw payload, and sends revision on save', async () => {
    const rawCorruptedPayload = { invalidField: true, badValue: '<script>alert(1)</script>' };

    vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
      status: 'found',
      data: {
        key: 'site.contact',
        value: rawCorruptedPayload,
        revision: 4,
        corrupted: true,
      },
      etag: 4,
    });

    const updateSpy = vi.spyOn(clientModule, 'updateSetting').mockResolvedValue({
      data: {
        key: 'site.contact',
        value: { email: 'repaired@example.com' },
        revision: 5,
      },
      revision: 5,
      etag: 5,
    });

    render(
      <MemoryRouter initialEntries={['/settings/site.contact']}>
        <Routes>
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    // Corrupted banner
    await waitFor(() => {
      expect(screen.getByText(/stored in an invalid shape and must be repaired/i)).toBeTruthy();
    });

    // Displays raw value inside a pre element as text
    const pre = screen.getByTestId('corrupted-raw-pre');
    expect(pre).toBeTruthy();
    expect(pre.textContent).toContain('badValue');
    expect(pre.textContent).toContain('<script>alert(1)</script>');

    // Fill valid data into the repair form
    const emailInput = screen.getByLabelText(/Email/i);
    fireEvent.change(emailInput, { target: { value: 'repaired@example.com' } });

    const saveButton = screen.getByRole('button', { name: /^Save$/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('site.contact', expect.objectContaining({ email: 'repaired@example.com' }), 4);
    });

    await waitFor(() => {
      expect(screen.queryByText(/stored in an invalid shape/i)).toBeNull();
      expect(screen.getByText(/Revision: 5/i)).toBeTruthy();
    });
  });

  it('failed to load: shows error banner and Retry button that reloads setting', async () => {
    vi.spyOn(clientModule, 'getSetting')
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        status: 'found',
        data: {
          key: 'site.contact',
          value: { email: 'retried@example.com' },
          revision: 1,
        },
        etag: 1,
      });

    render(
      <MemoryRouter initialEntries={['/settings/site.contact']}>
        <Routes>
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText(/Failed to load setting/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /^Retry$/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Retry$/i }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('retried@example.com')).toBeTruthy();
      expect(screen.queryByText(/Failed to load setting/i)).toBeNull();
    });
  });
});
