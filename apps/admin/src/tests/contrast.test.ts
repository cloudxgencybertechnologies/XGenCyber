import { describe, it, expect } from 'vitest';

function sRGBtoLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean.slice(0, 1) + clean.slice(0, 1), 16);
    const g = parseInt(clean.slice(1, 2) + clean.slice(1, 2), 16);
    const b = parseInt(clean.slice(2, 3) + clean.slice(2, 3), 16);
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [r, g, b];
  }
  throw new Error(`Invalid hex color: ${hex}`);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  const rLin = sRGBtoLinear(r);
  const gLin = sRGBtoLinear(g);
  const bLin = sRGBtoLinear(b);
  return 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const brighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (brighter + 0.05) / (darker + 0.05);
}

describe('Admin Design Tokens & Status Badge Contrast (WCAG 2.2 AA)', () => {
  const STATUS_BADGE_PAIRS = [
    { name: 'Published badge: success-text on success-bg', fg: '#166534', bg: '#DCFCE7', min: 4.5 },
    { name: 'Draft badge: slate on sand/border', fg: '#5A6473', bg: '#E4E0D6', min: 4.5 },
    { name: 'Draft badge: slate on cream', fg: '#5A6473', bg: '#F6F3EC', min: 4.5 },
    { name: 'Draft badge: slate on white', fg: '#5A6473', bg: '#FFFFFF', min: 4.5 },
    { name: 'Warn badge: warn-text on warn-bg', fg: '#92400E', bg: '#FEF3C7', min: 4.5 },
    { name: 'Danger badge: danger-text on danger-bg', fg: '#991B1B', bg: '#FEE2E2', min: 4.5 },
    { name: 'Info badge: info-text on info-bg', fg: '#1E3A8A', bg: '#E3EAF8', min: 4.5 },
  ];

  it('verifies all status badge color pairs achieve >= 4.5:1 contrast', () => {
    const results: string[] = [];
    for (const pair of STATUS_BADGE_PAIRS) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      results.push(`${pair.name} [${pair.fg} on ${pair.bg}]: ${ratio.toFixed(2)}:1 (required >= ${pair.min}:1)`);
      expect(ratio).toBeGreaterThanOrEqual(pair.min);
    }
  });
});
