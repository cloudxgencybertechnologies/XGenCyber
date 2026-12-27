/**
 * Pure function to calculate WCAG 2.2 relative luminance and contrast ratio.
 * Reference: https://www.w3.org/WAI/GL/wiki/Relative_luminance
 */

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
