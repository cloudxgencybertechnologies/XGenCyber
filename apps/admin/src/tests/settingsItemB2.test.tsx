import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SettingsEditorPage } from '../pages/SettingsEditorPage.js';
import * as clientModule from '../api/client.js';

describe('M8e-1.1 ITEM B2: Settings Test Gaps (Story, Corrupted View)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('company.story', () => {
    it('submit sends exact body, paragraph under 10 chars shows error, and facts cannot exceed 6', async () => {
      const validParagraph = 'Antigravity cybersecurity defense firm established in 2020.';
      const initialFacts = [
        { label: 'Fact 1', value: '100+' },
        { label: 'Fact 2', value: '200+' },
        { label: 'Fact 3', value: '300+' },
        { label: 'Fact 4', value: '400+' },
        { label: 'Fact 5', value: '500+' },
        { label: 'Fact 6', value: '600+' },
      ];

      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'company.story',
          value: {
            paragraphs: [validParagraph],
            facts: initialFacts,
          },
          revision: 1,
        },
        etag: 1,
      });

      const updateSpy = vi.spyOn(clientModule, 'updateSetting');

      render(
        <MemoryRouter initialEntries={['/settings/company.story']}>
          <Routes>
            <Route path="/settings/:key" element={<SettingsEditorPage />} />
          </Routes>
        </MemoryRouter>,
      );

      const paraInput = await screen.findByDisplayValue(validParagraph);

      // Facts cannot exceed 6: Add Fact button is disabled when at max limit of 6
      const addFactButton = screen.getByRole('button', { name: /Add Fact/i }) as HTMLButtonElement;
      expect(addFactButton.disabled).toBe(true);

      // Paragraph under 10 characters shows error
      fireEvent.change(paraInput, { target: { value: 'Too short' } });
      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(screen.getAllByText(/>=10 characters/i).length).toBeGreaterThanOrEqual(1);
      });
      expect(updateSpy).not.toHaveBeenCalled();

      // Submit sends exact body
      fireEvent.change(paraInput, { target: { value: validParagraph } });
      updateSpy.mockResolvedValueOnce({
        data: {
          key: 'company.story',
          value: { paragraphs: [validParagraph], facts: initialFacts },
          revision: 2,
        },
        revision: 2,
        etag: 2,
      });

      fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'company.story',
          { paragraphs: [validParagraph], facts: initialFacts },
          1,
        );
      });
    });
  });

  describe('Corrupted view', () => {
    it('truncates very long raw value to 2000 chars limit and renders <script> as literal text', async () => {
      const veryLongString = 'X'.repeat(3000);
      const rawCorruptedPayload = {
        xssAttempt: '<script>alert("corrupted")</script>',
        giantField: veryLongString,
      };

      vi.spyOn(clientModule, 'getSetting').mockResolvedValue({
        status: 'found',
        data: {
          key: 'site.contact',
          value: rawCorruptedPayload,
          revision: 1,
          corrupted: true,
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

      await screen.findByText(/stored in an invalid shape and must be repaired/i);

      const pre = screen.getByTestId('corrupted-raw-pre');
      expect(pre).toBeTruthy();

      // Raw value containing <script> shows as literal text without HTML execution
      expect(pre.textContent).toContain('<script>');
      expect(pre.textContent).toContain('alert(\\"corrupted\\")');
      expect(pre.getElementsByTagName('script').length).toBe(0);

      // Very long raw value is truncated to 2000 chars limit with ... [truncated]
      expect(pre.textContent).toContain('... [truncated]');
      // 2000 chars + '\n... [truncated]'.length (17 chars) = 2017 characters max
      expect(pre.textContent!.length).toBeLessThanOrEqual(2025);
    });
  });
});
