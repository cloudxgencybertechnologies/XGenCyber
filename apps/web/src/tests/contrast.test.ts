import { describe, it, expect } from 'vitest';
import { contrastRatio } from '../lib/contrast.js';

describe('WCAG 2.2 AA Contrast Verification', () => {
  const COLOR_PAIRS = [
    { name: 'white on red (primary button)', fg: '#FFFFFF', bg: '#D4141C', min: 4.5 },
    { name: 'white on red-hover (button hover)', fg: '#FFFFFF', bg: '#B80F18', min: 4.5 },
    { name: 'red on white (links on cards)', fg: '#D4141C', bg: '#FFFFFF', min: 4.5 },
    { name: 'red on surface (links on page surface)', fg: '#D4141C', bg: '#F4F5F7', min: 4.5 },
    { name: 'silver on carbon (body text on carbon dark sections)', fg: '#C9CDD4', bg: '#0A0A0C', min: 4.5 },
    { name: 'silver on charcoal (body text on charcoal cards)', fg: '#C9CDD4', bg: '#15151A', min: 4.5 },
    { name: 'white on carbon (headings on carbon dark sections)', fg: '#FFFFFF', bg: '#0A0A0C', min: 4.5 },
    { name: 'white on charcoal (headings on charcoal cards)', fg: '#FFFFFF', bg: '#15151A', min: 4.5 },
    { name: 'steel on carbon (secondary text on carbon)', fg: '#8A919C', bg: '#0A0A0C', min: 4.5 },
    { name: 'steel on charcoal (secondary text on charcoal)', fg: '#8A919C', bg: '#15151A', min: 4.5 },
    { name: 'ink on white (card text)', fg: '#0B0B0F', bg: '#FFFFFF', min: 4.5 },
    { name: 'ink on surface (page body text)', fg: '#0B0B0F', bg: '#F4F5F7', min: 4.5 },
    { name: 'slate on white (secondary text on cards)', fg: '#4A5160', bg: '#FFFFFF', min: 4.5 },
    { name: 'slate on surface (secondary text on page)', fg: '#4A5160', bg: '#F4F5F7', min: 4.5 },
    { name: 'danger-text on danger-bg (CRITICAL badge)', fg: '#991B1B', bg: '#FEE2E2', min: 4.5 },
    { name: 'danger-text on white (form field error on cards)', fg: '#991B1B', bg: '#FFFFFF', min: 4.5 },
    { name: 'danger-text on surface (form field error on page)', fg: '#991B1B', bg: '#F4F5F7', min: 4.5 },
    { name: 'warn-text on warn-bg (HIGH badge)', fg: '#92400E', bg: '#FEF3C7', min: 4.5 },
    { name: 'success-text on success-bg (Success / Published badge)', fg: '#166534', bg: '#DCFCE7', min: 4.5 },
    { name: 'success-text on white (publish action button text)', fg: '#166534', bg: '#FFFFFF', min: 4.5 },
    { name: 'warn-text on white (unpublish action button text)', fg: '#92400E', bg: '#FFFFFF', min: 4.5 },
    { name: 'danger-text on white (delete action button text)', fg: '#991B1B', bg: '#FFFFFF', min: 4.5 },
    { name: 'slate on border (draft badge text)', fg: '#4A5160', bg: '#E2E4E9', min: 4.5 },
  ];

  const UI_ONLY_PAIRS = [
    { name: 'red on carbon (UI large shape / border only; < 4.5:1 text prohibited)', fg: '#D4141C', bg: '#0A0A0C', min: 3.0 },
  ];

  const FOCUS_RING_PAIRS = [
    { name: 'red focus ring on white', fg: '#D4141C', bg: '#FFFFFF', min: 3.0 },
    { name: 'red focus ring on surface', fg: '#D4141C', bg: '#F4F5F7', min: 3.0 },
    { name: 'silver focus ring on carbon', fg: '#C9CDD4', bg: '#0A0A0C', min: 3.0 },
    { name: 'white focus ring on carbon', fg: '#FFFFFF', bg: '#0A0A0C', min: 3.0 },
    { name: 'silver focus ring on charcoal', fg: '#C9CDD4', bg: '#15151A', min: 3.0 },
  ];

  it('verifies all component text/background pairs achieve >= 4.5:1 contrast', () => {
    const results: string[] = [];
    for (const pair of COLOR_PAIRS) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      results.push(`${pair.name} [${pair.fg} on ${pair.bg}]: ${ratio.toFixed(2)}:1 (required >= ${pair.min}:1)`);
      expect(ratio).toBeGreaterThanOrEqual(pair.min);
    }
    console.log('--- WCAG 2.2 AA Component Text Contrast Results ---\n' + results.join('\n'));
  });

  it('verifies UI-only component pairs achieve >= 3:1 contrast and are clearly labelled', () => {
    const results: string[] = [];
    for (const pair of UI_ONLY_PAIRS) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      results.push(`${pair.name} [${pair.fg} on ${pair.bg}]: ${ratio.toFixed(2)}:1 (required >= ${pair.min}:1)`);
      expect(ratio).toBeGreaterThanOrEqual(pair.min);
    }
    console.log('--- UI-Only Component Contrast Results ---\n' + results.join('\n'));
  });

  it('verifies focus ring colors achieve >= 3:1 contrast for UI components', () => {
    const results: string[] = [];
    for (const pair of FOCUS_RING_PAIRS) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      results.push(`${pair.name} [${pair.fg} on ${pair.bg}]: ${ratio.toFixed(2)}:1 (required >= ${pair.min}:1)`);
      expect(ratio).toBeGreaterThanOrEqual(pair.min);
    }
    console.log('--- Focus Ring Contrast Results ---\n' + results.join('\n'));
  });
});
