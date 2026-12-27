import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SettingsEditorPage } from '../pages/SettingsEditorPage.js';
import * as clientModule from '../api/client.js';

describe('Settings Forms E3: home.engagement & company.story (D5, D11)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('home.engagement', () => {
    it('renders repeatable cards and nested repeatable bullets with add/remove/move', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'home.engagement',
          value: {
            cards: [
              {
                name: 'Advisory Retainer',
                description: 'On-demand principal security architect advisory.',
                bullets: ['Monthly threat briefings', 'Architecture reviews'],
                ctaLabel: 'Learn More',
              },
            ],
          },
          revision: 1,
        },
        etag: 1,
      });

      const updateSpy = vi.spyOn(clientModule, 'updateSetting').mockResolvedValue({
        data: {
          key: 'home.engagement',
          value: {
            cards: [
              {
                name: 'Advisory Retainer',
                description: 'On-demand principal security architect advisory.',
                bullets: [
                  'Monthly threat briefings',
                  'Architecture reviews',
                  'Incident drill workshops',
                ],
                ctaLabel: 'Book Consultation',
              },
            ],
          },
          revision: 2,
        },
        revision: 2,
        etag: 2,
      });

      render(
        <MemoryRouter initialEntries={['/settings/home.engagement']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Advisory Retainer')).toBeTruthy();
        expect(screen.getByDisplayValue('Monthly threat briefings')).toBeTruthy();
      });

      // Add a third bullet point
      const addBulletBtn = screen.getByRole('button', { name: /Add Bullet/i });
      fireEvent.click(addBulletBtn);

      const bulletInputs = screen.getAllByLabelText(/Bullet #/i);
      expect(bulletInputs.length).toBe(3);
      fireEvent.change(bulletInputs[2]!, { target: { value: 'Incident drill workshops' } });

      // Update CTA Label
      const ctaInput = screen.getByLabelText(/CTA Button Label/i);
      fireEvent.change(ctaInput, { target: { value: 'Book Consultation' } });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'home.engagement',
          {
            cards: [
              {
                name: 'Advisory Retainer',
                description: 'On-demand principal security architect advisory.',
                bullets: [
                  'Monthly threat briefings',
                  'Architecture reviews',
                  'Incident drill workshops',
                ],
                ctaLabel: 'Book Consultation',
              },
            ],
          },
          1,
        );
      });
    });

    it('enforces maximum limit of 6 cards and 6 bullets', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'home.engagement',
          value: {
            cards: Array.from({ length: 6 }, (_, i) => ({
              name: `Model ${i + 1}`,
              description: `Description ${i + 1}`,
              bullets: Array.from({ length: 6 }, (__, b) => `Bullet ${b + 1}`),
              ctaLabel: 'Explore',
            })),
          },
          revision: 1,
        },
        etag: 1,
      });

      render(
        <MemoryRouter initialEntries={['/settings/home.engagement']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue('Model 1')).toBeTruthy();
      });

      // Add Card button must be disabled at max 6 cards
      const addCardBtn = screen.getByRole('button', { name: /Add Card/i });
      expect(addCardBtn.hasAttribute('disabled')).toBe(true);

      // Add Bullet button inside card 1 must be disabled at max 6 bullets
      const addBulletBtns = screen.getAllByRole('button', { name: /Add Bullet/i });
      expect(addBulletBtns[0]?.hasAttribute('disabled')).toBe(true);
    });
  });

  describe('company.story', () => {
    it('renders repeatable paragraphs with character counter and repeatable facts', async () => {
      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'company.story',
          value: {
            paragraphs: [
              'Founded by senior offensive security researchers with deep nation-state defense experience.',
            ],
            facts: [{ label: 'Enterprises Protected', value: '150+' }],
          },
          revision: 1,
        },
        etag: 1,
      });

      const updateSpy = vi.spyOn(clientModule, 'updateSetting').mockResolvedValue({
        data: {
          key: 'company.story',
          value: {
            paragraphs: [
              'Founded by senior offensive security researchers with deep nation-state defense experience.',
              'We deliver proactive threat assessment and AI engineering.',
            ],
            facts: [
              { label: 'Enterprises Protected', value: '150+' },
              { label: 'Detection Rate', value: '99.9%' },
            ],
          },
          revision: 2,
        },
        revision: 2,
        etag: 2,
      });

      render(
        <MemoryRouter initialEntries={['/settings/company.story']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByDisplayValue(/offensive security researchers/i)).toBeTruthy();
        expect(screen.getByDisplayValue('Enterprises Protected')).toBeTruthy();
      });

      // Add a paragraph
      const addParaBtn = screen.getByRole('button', { name: /Add Paragraph/i });
      fireEvent.click(addParaBtn);

      const paraTextareas = screen.getAllByLabelText(/Story Paragraph #/i);
      expect(paraTextareas.length).toBe(2);
      fireEvent.change(paraTextareas[1]!, {
        target: { value: 'We deliver proactive threat assessment and AI engineering.' },
      });

      // Add a fact
      const addFactBtn = screen.getByRole('button', { name: /Add Fact/i });
      fireEvent.click(addFactBtn);

      const factLabels = screen.getAllByLabelText(/Fact Label/i);
      const factValues = screen.getAllByLabelText(/Fact Value/i);
      expect(factLabels.length).toBe(2);
      fireEvent.change(factLabels[1]!, { target: { value: 'Detection Rate' } });
      fireEvent.change(factValues[1]!, { target: { value: '99.9%' } });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'company.story',
          {
            paragraphs: [
              'Founded by senior offensive security researchers with deep nation-state defense experience.',
              'We deliver proactive threat assessment and AI engineering.',
            ],
            facts: [
              { label: 'Enterprises Protected', value: '150+' },
              { label: 'Detection Rate', value: '99.9%' },
            ],
          },
          1,
        );
      });
    });
  });
});
