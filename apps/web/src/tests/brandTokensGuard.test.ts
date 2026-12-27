import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

function getWebSrcFiles(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'tests' && entry.name !== 'node_modules' && entry.name !== '.next') {
        results.push(...getWebSrcFiles(fullPath));
      }
    } else if (
      (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts') || entry.name.endsWith('.css')) &&
      !entry.name.includes('.test.')
    ) {
      results.push(fullPath);
    }
  }

  return results;
}

describe('M12-17 Subtask 1: Brand Tokens & Focus Ring Guard', () => {
  const srcDir = path.resolve(__dirname, '..');
  const globalsCssPath = path.resolve(srcDir, 'app', 'globals.css');
  const globalsCss = fs.readFileSync(globalsCssPath, 'utf8');

  it('verifies global :focus-visible defines red for default light surfaces and silver/white on carbon/charcoal surfaces', () => {
    // 1. Default :focus-visible must use var(--color-red)
    expect(globalsCss).toMatch(/:focus-visible\s*\{[^}]*outline(-color)?:\s*[^;]*var\(--color-red\)/);

    // 2. Carbon and charcoal scoped :focus-visible must use var(--color-silver) or var(--color-white)
    expect(globalsCss).toMatch(/\.bg-carbon\s+:focus-visible[^{]*\{[^}]*outline-color:\s*var\(--color-(?:silver|white)\)/);
    expect(globalsCss).toMatch(/\.bg-charcoal\s+:focus-visible[^{]*\{[^}]*outline-color:\s*var\(--color-(?:silver|white)\)/);
  });

  it('ensures no class in apps/web/src uses removed token names (blue, blue-hover, soft-blue, navy, cream, lime, lime-text)', () => {
    const files = getWebSrcFiles(srcDir);
    const removedTokens = ['blue-hover', 'soft-blue', 'lime-text', 'lime', 'navy', 'blue', 'cream'];
    const violations: Array<{ file: string; line: number; token: string; classMatch: string }> = [];

    // Prefix pattern: (bg|text|border|ring|outline|fill|stroke|from|via|to|divide|placeholder|accent|caret|shadow)
    // Note: avoid false positives like info-bg or danger-text
    const pattern = /(?:^|[\s"'`:[\]])([a-zA-Z0-9_\-[\]]*?(?:bg|text|border|ring|outline|fill|stroke|from|via|to|divide|placeholder|accent|caret|shadow)-([a-z0-9-]+))(?:\/[0-9]+)?(?=[\s"'`}[\]);,>]|$)/g;

    for (const file of files) {
      // Skip globals.css @theme block definition in this scan
      let content = fs.readFileSync(file, 'utf8');
      if (file.endsWith('globals.css')) {
        content = content.replace(/@theme\s*\{[\s\S]*?\}/, '');
      }

      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;

        const matches = line.matchAll(pattern);
        for (const match of matches) {
          const fullClass = match[1];
          let colorCandidate = match[2];
          if (!fullClass || !colorCandidate) continue;
          if (colorCandidate.includes('/')) {
            const parts = colorCandidate.split('/');
            if (parts[0]) colorCandidate = parts[0];
          }

          if (removedTokens.includes(colorCandidate)) {
            violations.push({
              file: path.relative(srcDir, file),
              line: i + 1,
              token: colorCandidate,
              classMatch: fullClass,
            });
          }
        }
      }
    }

    expect(
      violations,
      `Found ${violations.length} usages of removed tokens in apps/web/src:\n` +
        violations.slice(0, 20).map((v) => `  ${v.file}:${v.line} -> ${v.classMatch} (removed: ${v.token})`).join('\n') +
        (violations.length > 20 ? `\n  ... and ${violations.length - 20} more.` : '')
    ).toHaveLength(0);
  });

  it('ensures no small-text red-on-carbon pairing exists in the contrast table with requirement >= 4.5:1', () => {
    const contrastTestPath = path.resolve(__dirname, 'contrast.test.ts');
    const content = fs.readFileSync(contrastTestPath, 'utf8');

    // Parse COLOR_PAIRS in contrast.test.ts
    // Ensure that if red on carbon (#D4141C on #0A0A0C) appears, it is strictly UI-only (< 4.5:1)
    const lines = content.split('\n');
    let hasIllegalRedOnCarbonText = false;

    for (const line of lines) {
      if (
        (line.includes('#D4141C') && line.includes('#0A0A0C')) ||
        (line.includes('#0A0A0C') && line.includes('#D4141C'))
      ) {
        // If it specifies min: 4.5 or is in normal text array, that violates rule
        if (/min:\s*4\.5/.test(line)) {
          hasIllegalRedOnCarbonText = true;
        }
      }
    }

    expect(hasIllegalRedOnCarbonText, 'red on carbon (#D4141C on #0A0A0C) cannot be required as >= 4.5:1 text pair').toBe(false);
  });
});
