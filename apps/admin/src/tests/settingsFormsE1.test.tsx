import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SettingsEditorPage } from '../pages/SettingsEditorPage.js';
import * as clientModule from '../api/client.js';

describe('Settings Forms E1: site.social & site.notifications (D5, SEC-020, D11)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('site.social', () => {
    it('renders URL fields, omits empty inputs on submit, and sends valid URLs', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'site.social',
          value: {
            linkedin: 'https://linkedin.com/company/example',
            github: 'https://github.com/example',
          },
          revision: 1,
        },
        etag: 1,
      });

      const updateSpy = vi.spyOn(clientModule, 'updateSetting').mockResolvedValue({
        data: {
          key: 'site.social',
          value: {
            linkedin: 'https://linkedin.com/company/example',
            github: 'https://github.com/example',
            x: 'https://x.com/example',
          },
          revision: 2,
        },
        revision: 2,
        etag: 2,
      });

      render(
        <MemoryRouter initialEntries={['/settings/site.social']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('https://linkedin.com/company/example')).toBeTruthy();
        expect(screen.getByDisplayValue('https://github.com/example')).toBeTruthy();
      });

      // Enter X URL
      const xInput = screen.getByLabelText(/X \(Twitter\)/i);
      fireEvent.change(xInput, { target: { value: 'https://x.com/example' } });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'site.social',
          {
            linkedin: 'https://linkedin.com/company/example',
            github: 'https://github.com/example',
            x: 'https://x.com/example',
          },
          1,
        );
      });
    });

    it('validates URL format and shows client validation error for invalid URL', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'missing',
        data: null,
        etag: null,
      });

      render(
        <MemoryRouter initialEntries={['/settings/site.social']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: /Social Media Links/i })).toBeTruthy();
      });

      const linkedinInput = screen.getByLabelText(/LinkedIn/i);
      fireEvent.change(linkedinInput, { target: { value: 'not-a-valid-url' } });

      fireEvent.click(screen.getByRole('button', { name: /^Create$/i }));

      await waitFor(() => {
        expect(screen.getAllByText(/Invalid url/i).length).toBeGreaterThanOrEqual(1);
      });
    });
  });

  describe('site.notifications (SEC-020)', () => {
    it('displays admin-only security note and renders repeatable email inputs with max 5', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'site.notifications',
          value: {
            leadRecipients: ['alerts@company.com', 'security@company.com'],
          },
          revision: 2,
        },
        etag: 2,
      });

      const updateSpy = vi.spyOn(clientModule, 'updateSetting').mockResolvedValue({
        data: {
          key: 'site.notifications',
          value: {
            leadRecipients: ['alerts@company.com', 'security@company.com', 'soc@company.com'],
          },
          revision: 3,
        },
        revision: 3,
        etag: 3,
      });

      render(
        <MemoryRouter initialEntries={['/settings/site.notifications']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      // Verify admin-only warning note (SEC-020)
      await waitFor(() => {
        expect(
          screen.getByText(/Visible to administrators only\. Never shown on the public site\./i),
        ).toBeTruthy();
      });

      expect(screen.getByDisplayValue('alerts@company.com')).toBeTruthy();
      expect(screen.getByDisplayValue('security@company.com')).toBeTruthy();

      // Add a third recipient
      const addBtn = screen.getByRole('button', { name: /Add recipient/i });
      fireEvent.click(addBtn);

      const inputs = screen.getAllByLabelText(/Lead recipient email/i);
      expect(inputs.length).toBe(3);
      fireEvent.change(inputs[2]!, { target: { value: 'soc@company.com' } });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'site.notifications',
          {
            leadRecipients: ['alerts@company.com', 'security@company.com', 'soc@company.com'],
          },
          2,
        );
      });
    });

    it('disables Add button when reaching maximum limit of 5 recipients', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'site.notifications',
          value: {
            leadRecipients: [
              '1@a.com',
              '2@a.com',
              '3@a.com',
              '4@a.com',
              '5@a.com',
            ],
          },
          revision: 1,
        },
        etag: 1,
      });

      render(
        <MemoryRouter initialEntries={['/settings/site.notifications']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getAllByLabelText(/Lead recipient email/i).length).toBe(5);
      });

      const addBtn = screen.getByRole('button', { name: /Add recipient/i });
      expect(addBtn.hasAttribute('disabled')).toBe(true);
    });
  });
});
