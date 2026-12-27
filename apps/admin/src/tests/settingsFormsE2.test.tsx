import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SettingsEditorPage } from '../pages/SettingsEditorPage.js';
import * as clientModule from '../api/client.js';

describe('Settings Forms E2: home.hero & home.trustItems (D5, D11)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('home.hero', () => {
    it('renders hero fields and live React <em> headline preview', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'home.hero',
          value: {
            label: 'Cybersecurity Excellence',
            headlineParts: {
              regular: 'Next-Generation',
              italicAccent: 'Defense Systems',
              suffix: 'for Enterprise',
            },
            subtext: 'Comprehensive proactive cyber protection and modern architecture for resilient enterprise infrastructure.',
            primaryCta: { label: 'Explore Services', href: '/services' },
            secondaryCta: { label: 'Contact Us', href: '/contact' },
            note: 'Trusted by security leaders worldwide',
          },
          revision: 1,
        },
        etag: 1,
      });

      render(
        <MemoryRouter initialEntries={['/settings/home.hero']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Cybersecurity Excellence')).toBeTruthy();
      });

      // Verify live headline preview with normal React <em> element
      const preview = screen.getByTestId('headline-preview');
      expect(preview.textContent).toBe('Next-Generation Defense Systems for Enterprise');
      const em = preview.querySelector('em');
      expect(em).toBeTruthy();
      expect(em?.textContent).toBe('Defense Systems');

      // Update regular headline part and verify live preview updates
      const regInput = screen.getByLabelText(/Regular Headline/i);
      fireEvent.change(regInput, { target: { value: 'Advanced' } });

      expect(preview.textContent).toBe('Advanced Defense Systems for Enterprise');
    });

    it('submits valid hero payload and omits empty suffix', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'missing',
        data: null,
        etag: null,
      });

      const updateSpy = vi.spyOn(clientModule, 'updateSetting').mockResolvedValue({
        data: {
          key: 'home.hero',
          value: {
            label: 'Security Overview',
            headlineParts: {
              regular: 'Elite Defense',
              italicAccent: 'Guaranteed',
            },
            subtext: 'A minimum of ten characters long subtext description for hero section.',
            primaryCta: { label: 'Start Now', href: '/services' },
            secondaryCta: { label: 'Learn More', href: '/company' },
            note: 'Free consultation',
          },
          revision: 0,
        },
        revision: 0,
        etag: 0,
      });

      render(
        <MemoryRouter initialEntries={['/settings/home.hero']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: /Homepage Hero Banner/i })).toBeTruthy();
      });

      fireEvent.change(screen.getByLabelText(/Category Badge Label/i), { target: { value: 'Security Overview' } });
      fireEvent.change(screen.getByLabelText(/Regular Headline/i), { target: { value: 'Elite Defense' } });
      fireEvent.change(screen.getByLabelText(/Italic Accent Headline/i), { target: { value: 'Guaranteed' } });
      // Suffix left empty
      fireEvent.change(screen.getByLabelText(/Hero Subtext/i), {
        target: { value: 'A minimum of ten characters long subtext description for hero section.' },
      });
      fireEvent.change(screen.getByLabelText(/Primary CTA Label/i), { target: { value: 'Start Now' } });
      fireEvent.change(screen.getByLabelText(/Primary CTA URL/i), { target: { value: '/services' } });
      fireEvent.change(screen.getByLabelText(/Secondary CTA Label/i), { target: { value: 'Learn More' } });
      fireEvent.change(screen.getByLabelText(/Secondary CTA URL/i), { target: { value: '/company' } });
      fireEvent.change(screen.getByLabelText(/Banner Note/i), { target: { value: 'Free consultation' } });

      fireEvent.click(screen.getByRole('button', { name: /^Create$/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'home.hero',
          {
            label: 'Security Overview',
            headlineParts: {
              regular: 'Elite Defense',
              italicAccent: 'Guaranteed',
            },
            subtext: 'A minimum of ten characters long subtext description for hero section.',
            primaryCta: { label: 'Start Now', href: '/services' },
            secondaryCta: { label: 'Learn More', href: '/company' },
            note: 'Free consultation',
          },
          undefined,
        );
      });
    });
  });

  describe('home.trustItems', () => {
    it('renders exactly 4 fixed plain-text inputs without add/remove buttons and submits tuple', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'home.trustItems',
          value: [
            '100% Threat Detection',
            '24/7 Incident Response',
            'Zero Trust Architecture',
            'ISO 27001 Certified',
          ],
          revision: 1,
        },
        etag: 1,
      });

      const updateSpy = vi.spyOn(clientModule, 'updateSetting').mockResolvedValue({
        data: {
          key: 'home.trustItems',
          value: [
            '100% Threat Detection',
            '24/7 Incident Response',
            'Zero Trust Architecture',
            'SOC 2 Type II Audited',
          ],
          revision: 2,
        },
        revision: 2,
        etag: 2,
      });

      render(
        <MemoryRouter initialEntries={['/settings/home.trustItems']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('100% Threat Detection')).toBeTruthy();
      });

      // Assert exactly 4 inputs exist
      const inputs = screen.getAllByLabelText(/Trust Item #/i);
      expect(inputs.length).toBe(4);

      // Verify no add or remove buttons exist
      expect(screen.queryByRole('button', { name: /Add/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /Remove/i })).toBeNull();

      // Edit item 4
      fireEvent.change(inputs[3]!, { target: { value: 'SOC 2 Type II Audited' } });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'home.trustItems',
          [
            '100% Threat Detection',
            '24/7 Incident Response',
            'Zero Trust Architecture',
            'SOC 2 Type II Audited',
          ],
          1,
        );
      });
    });
  });
});
