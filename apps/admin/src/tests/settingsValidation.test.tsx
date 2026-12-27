import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SettingsEditorPage } from '../pages/SettingsEditorPage.js';
import * as clientModule from '../api/client.js';
import { ApiError } from '../api/client.js';

describe('Settings Validation & Error Mapping (ITEM F, D7, D11)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('client validation: shows error summary, links to fields, and focuses first invalid field', async () => {
    vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
      status: 'found',
      data: {
        key: 'site.contact',
        value: { email: 'initial@example.com' },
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

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Contact & Support/i })).toBeTruthy();
    });

    // Enter invalid email
    const emailInput = screen.getByLabelText(/Email/i);
    fireEvent.change(emailInput, { target: { value: 'not-an-email' } });

    // Submit form
    const saveButton = screen.getByRole('button', { name: /^Save$/i });
    fireEvent.click(saveButton);

    // Schema validation fails: updateSetting must NOT be called
    await waitFor(() => {
      expect(screen.getByRole('region', { name: /Validation error summary/i })).toBeTruthy();
    });
    expect(updateSpy).not.toHaveBeenCalled();

    // Summary contains link to invalid field
    const errorLink = screen.getByRole('link', { name: /email:/i });
    expect(errorLink).toBeTruthy();
    expect(errorLink.getAttribute('href')).toBe('#field-email');

    // Field error is displayed on input
    expect(screen.getByRole('alert').textContent).toMatch(/Invalid email/i);

    // First error input was focused
    expect(document.activeElement).toBe(emailInput);
  });

  it('server 400 error mapping: maps nested field paths and shows unmapped errors in alert', async () => {
    vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
      status: 'found',
      data: {
        key: 'home.engagement',
        value: {
          cards: [
            {
              name: 'Card 1',
              description: 'Description 1',
              bullets: ['Bullet 1', 'Bullet 2'],
              ctaLabel: 'Learn More',
            },
          ],
        },
        revision: 2,
      },
      etag: 2,
    });

    // Mock updateSetting to throw 400 with deep Zod format() details
    vi.spyOn(clientModule, 'updateSetting').mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: {
          cards: {
            '0': {
              name: { _errors: ['Server: Card name is already used'] },
              bullets: {
                '1': { _errors: ['Server: Bullet 2 is invalid'] },
              },
            },
          },
          _errors: ['Global server error: Engagement configuration rejected'],
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={['/settings/home.engagement']}>
        <Routes>
          <Route path="/settings/:key" element={<SettingsEditorPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Engagement Models/i })).toBeTruthy();
    });

    // Submit form
    const saveButton = screen.getByRole('button', { name: /^Save$/i });
    fireEvent.click(saveButton);

    // Deep server errors are mapped to specific field inputs
    await waitFor(() => {
      const cardNameError = document.getElementById('field-cards-0-name-error');
      expect(cardNameError?.textContent).toMatch(/Server: Card name is already used/i);
      const bulletError = document.getElementById('field-cards-0-bullets-1-error');
      expect(bulletError?.textContent).toMatch(/Server: Bullet 2 is invalid/i);
    });

    // Root/unmapped error is displayed in the danger Alert and summary
    expect(screen.getAllByText(/Global server error: Engagement configuration rejected/i).length).toBeGreaterThanOrEqual(1);

    // Summary links are rendered for nested paths
    const cardNameLink = screen.getByRole('link', { name: /cards\.0\.name:/i });
    expect(cardNameLink.getAttribute('href')).toBe('#field-cards-0-name');

    const bulletLink = screen.getByRole('link', { name: /cards\.0\.bullets\.1:/i });
    expect(bulletLink.getAttribute('href')).toBe('#field-cards-0-bullets-1');
  });
});
