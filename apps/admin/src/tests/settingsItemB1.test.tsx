import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SettingsEditorPage } from '../pages/SettingsEditorPage.js';
import * as clientModule from '../api/client.js';
import { ApiError } from '../api/client.js';

describe('M8e-1.1 ITEM B1: Settings Test Gaps (Contact, Notifications, Engagement)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('site.contact', () => {
    it('renders from a value and submit sends exact PUT body', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'site.contact',
          value: {
            email: 'contact@example.com',
            phone: '+1-555-0100',
            address: '100 Security Way',
            hours: 'Mon-Fri 9am-5pm',
            responseTime: 'Under 1 hour',
          },
          revision: 2,
        },
        etag: 2,
      });

      const updateSpy = vi.spyOn(clientModule, 'updateSetting').mockResolvedValue({
        data: {
          key: 'site.contact',
          value: { email: 'contact@example.com' },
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
        expect(screen.getByDisplayValue('contact@example.com')).toBeTruthy();
        expect(screen.getByDisplayValue('+1-555-0100')).toBeTruthy();
        expect(screen.getByDisplayValue('100 Security Way')).toBeTruthy();
        expect(screen.getByDisplayValue('Mon-Fri 9am-5pm')).toBeTruthy();
        expect(screen.getByDisplayValue('Under 1 hour')).toBeTruthy();
      });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'site.contact',
          {
            email: 'contact@example.com',
            phone: '+1-555-0100',
            address: '100 Security Way',
            hours: 'Mon-Fri 9am-5pm',
            responseTime: 'Under 1 hour',
          },
          2,
        );
      });
    });

    it('invalid email shows client error, and empty optional fields are omitted from PUT body', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'site.contact',
          value: {
            email: 'contact@example.com',
            phone: '+1-555-0100',
          },
          revision: 1,
        },
        etag: 1,
      });

      const updateSpy = vi.spyOn(clientModule, 'updateSetting');

      render(
        <MemoryRouter initialEntries={['/settings/site.contact']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      const emailInput = await screen.findByLabelText(/Email/i);
      fireEvent.change(emailInput, { target: { value: 'invalid-email-format' } });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(screen.getAllByText(/Invalid email address/i).length).toBeGreaterThanOrEqual(1);
      });
      expect(updateSpy).not.toHaveBeenCalled();

      // Now set valid email and clear optional phone field
      fireEvent.change(emailInput, { target: { value: 'clean@example.com' } });
      const phoneInput = screen.getByLabelText(/Phone/i);
      fireEvent.change(phoneInput, { target: { value: '   ' } });

      updateSpy.mockResolvedValueOnce({
        data: { key: 'site.contact', value: { email: 'clean@example.com' }, revision: 2 },
        revision: 2,
        etag: 2,
      });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'site.contact',
          { email: 'clean@example.com' },
          1,
        );
      });
    });
  });

  describe('site.notifications', () => {
    it('submit sends exact body {leadRecipients:[...]}, cannot go below 1, and shows invalid email error', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'site.notifications',
          value: { leadRecipients: ['alerts@example.com'] },
          revision: 1,
        },
        etag: 1,
      });

      const updateSpy = vi.spyOn(clientModule, 'updateSetting');

      render(
        <MemoryRouter initialEntries={['/settings/site.notifications']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      const recipientInput = await screen.findByLabelText(/Lead recipient email #1/i);
      expect(recipientInput).toBeTruthy();

      // Cannot go below 1 recipient: No remove button exists when count is 1
      expect(screen.queryByRole('button', { name: /Remove recipient #1/i })).toBeNull();

      // Invalid email error
      fireEvent.change(recipientInput, { target: { value: 'not-an-email' } });
      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(screen.getAllByText(/Invalid email address/i).length).toBeGreaterThanOrEqual(1);
      });
      expect(updateSpy).not.toHaveBeenCalled();

      // Submit sends exact body {leadRecipients:[...]}
      fireEvent.change(recipientInput, { target: { value: 'valid-recipient@example.com' } });
      updateSpy.mockResolvedValueOnce({
        data: { key: 'site.notifications', value: { leadRecipients: ['valid-recipient@example.com'] }, revision: 2 },
        revision: 2,
        etag: 2,
      });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'site.notifications',
          { leadRecipients: ['valid-recipient@example.com'] },
          1,
        );
      });
    });
  });

  describe('home.engagement', () => {
    it('submit sends exact body, and server 400 with details for cards.0.bullets.1 maps to nested field', async () => {
      const initialCards = [
        {
          name: 'Advisory Retainer',
          description: 'Cybersecurity guidance and strategic advisory.',
          bullets: ['Threat intelligence briefings', 'Quarterly posture reviews'],
          ctaLabel: 'Learn More',
        },
      ];

      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'home.engagement',
          value: { cards: initialCards },
          revision: 4,
        },
        etag: 4,
      });

      const updateSpy = vi.spyOn(clientModule, 'updateSetting');

      render(
        <MemoryRouter initialEntries={['/settings/home.engagement']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await screen.findByDisplayValue('Advisory Retainer');

      // Server 400 error mapping to cards.0.bullets.1
      updateSpy.mockRejectedValueOnce(
        new ApiError({
          message: 'Validation failed',
          status: 400,
          code: 'VALIDATION_ERROR',
          details: {
            cards: {
              '0': {
                bullets: {
                  '1': {
                    _errors: ['Bullet #2 description is not allowed'],
                  },
                },
              },
            },
          },
        }),
      );

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(screen.getAllByText('Bullet #2 description is not allowed').length).toBeGreaterThanOrEqual(1);
      });

      // Submit sends exact body with nested cards and bullets
      updateSpy.mockResolvedValueOnce({
        data: { key: 'home.engagement', value: { cards: initialCards }, revision: 5 },
        revision: 5,
        etag: 5,
      });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'home.engagement',
          { cards: initialCards },
          4,
        );
      });
    });
  });
});
