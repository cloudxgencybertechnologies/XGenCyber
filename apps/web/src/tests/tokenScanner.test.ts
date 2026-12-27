import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

function getSourceFiles(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'tests' && entry.name !== 'node_modules' && entry.name !== '.next') {
        results.push(...getSourceFiles(fullPath));
      }
    } else if (
      (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
      !entry.name.includes('.test.')
    ) {
      results.push(fullPath);
    }
  }

  return results;
}

describe('ITEM 4: Styling Tokens Audit', () => {
  const srcDir = path.resolve(__dirname, '..');
  const globalsCssPath = path.resolve(srcDir, 'app', 'globals.css');

  // Extract all --color-<name> definitions from globals.css @theme block
  const globalsCss = fs.readFileSync(globalsCssPath, 'utf8');
  const themeColors = new Set<string>();
  const themeMatches = globalsCss.matchAll(/--color-([a-z0-9-]+):/g);
  for (const match of themeMatches) {
    if (match[1]) themeColors.add(match[1]);
  }

  // Allowed Tailwind default palette keywords per specification
  const allowedDefaults = new Set(['white', 'black', 'transparent', 'current', 'inherit']);

  // Non-color Tailwind utility values sharing these prefixes (font size, alignment, border width, etc.)
  const nonColorUtilities = new Set([
    // text-*
    'left', 'center', 'right', 'justify', 'start', 'end',
    'xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl',
    'wrap', 'nowrap', 'truncate', 'ellipsis', 'clip',
    // border-*
    't', 'b', 'l', 'r', 'x', 'y', '0', '1', '2', '4', '8',
    'solid', 'dashed', 'dotted', 'double', 'none', 'hidden',
    'collapse', 'separate',
    // bg-*
    'auto', 'cover', 'contain', 'fixed', 'local', 'scroll',
    'repeat', 'no-repeat', 'repeat-x', 'repeat-y',
    'clip-text', 'clip-border', 'clip-padding', 'clip-content',
    // ring-*
    'inset', 'offset',
    // shadow-*
    'sm', 'md', 'lg', 'xl', '2xl', 'inner', 'none',
    // outline-*
    'none', 'dashed', 'dotted', 'double',
    // divide-*
    'dashed', 'dotted', 'double', 'none',
  ]);

  it('ensures every Tailwind color class in apps/web/src references a defined @theme token or allowed keyword', () => {
    const files = getSourceFiles(srcDir);
    const colorClassPattern = /(?:^|[\s"'`:[\]])(bg|text|border|ring|from|to|via|fill|stroke|divide|outline|decoration|accent|caret|shadow)-([a-z0-9-]+)/g;

    const invalidOccurrences: Array<{ file: string; line: number; tokenClass: string; colorName: string }> = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;

        const matches = line.matchAll(colorClassPattern);
        for (const match of matches) {
          const prefix = match[1];
          let colorCandidate = match[2];
          if (!colorCandidate) continue;

          // Strip opacity modifiers like /50 or /40
          if (colorCandidate.includes('/')) {
            colorCandidate = colorCandidate.split('/')[0]!;
          }

          // Skip non-color utility tokens (e.g. text-sm, border-b, bg-gradient-to-b)
          if (nonColorUtilities.has(colorCandidate)) continue;
          if (colorCandidate.startsWith('gradient-')) continue;
          if (colorCandidate.startsWith('offset-')) continue; // ring-offset-2
          if (/^\d+$/.test(colorCandidate)) continue; // numeric border/ring width

          // Validate against @theme and allowed defaults
          const isValidColor = themeColors.has(colorCandidate) || allowedDefaults.has(colorCandidate);
          if (!isValidColor) {
            invalidOccurrences.push({
              file: path.relative(srcDir, file),
              line: i + 1,
              tokenClass: `${prefix}-${match[2]}`,
              colorName: colorCandidate,
            });
          }
        }
      }
    }

    const offenderList = invalidOccurrences
      .map((o) => `${o.file}:${o.line} -> ${o.tokenClass} (undefined token: "${o.colorName}")`)
      .join('\n');

    expect(
      invalidOccurrences.length,
      `Found ${invalidOccurrences.length} invalid Tailwind color classes referencing undefined tokens:\n${offenderList}`
    ).toBe(0);
  });
});
