/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { Button } from '../components/ui/Button';
import { contrastRatio } from '../lib/contrast';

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
      (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) &&
      !entry.name.includes('.test.')
    ) {
      results.push(fullPath);
    }
  }

  return results;
}

describe('ITEM A: Button className Color Guard (failing-first)', () => {
  const srcDir = path.resolve(__dirname, '..');
  const files = getWebSrcFiles(srcDir);

  it('ensures no <Button ...> in apps/web/src passes color utilities in className', () => {
    // Disallowed in Button className: bg-*, text-<colour>, border-<colour>, hover:bg-*
    // Allowed: layout/size/spacing utilities (w-full, justify-center, text-sm, text-base, etc.)
    const colorClassPattern =
      /\b(?:bg-[a-z0-9/-]+|hover:bg-[a-z0-9/-]+|border-[a-z0-9/-]+|text-(?:ink|carbon|charcoal|red|surface|white|slate|silver|steel|silver-soft|red-soft|danger-text|warn-text|info-text|success-text)[a-z0-9/-]*)\b/;

    const violations: Array<{ file: string; line: number; match: string }> = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i] || '';
        // Look for lines containing Button and className
        // or multiline Button tag with className
        if (line.includes('<Button') || line.includes('className=')) {
          // Check if this line or context has <Button ... className="..."
          // Match className attribute value
          const classAttrMatch = line.match(/className=["']([^"']+)["']/);
          if (classAttrMatch) {
            // Check if within a Button tag
            const isButtonContext =
              line.includes('<Button') ||
              (i > 0 && lines[i - 1]?.includes('<Button')) ||
              (i > 1 && lines[i - 2]?.includes('<Button')) ||
              (i > 2 && lines[i - 3]?.includes('<Button'));

            if (isButtonContext) {
              const classValue = classAttrMatch[1] || '';
              const matchedColor = classValue.match(colorClassPattern);
              if (matchedColor) {
                violations.push({
                  file: path.relative(srcDir, file),
                  line: i + 1,
                  match: `${matchedColor[0]} in "${classValue}"`,
                });
              }
            }
          }
        }
      }
    }

    expect(
      violations,
      `Found ${violations.length} <Button> className color utility violations:\n` +
        violations.map((v) => `  ${v.file}:${v.line} -> ${v.match}`).join('\n')
    ).toHaveLength(0);
  });
});

describe('ITEM A: Button outlineInverse Variant', () => {
  it('renders outlineInverse variant with expected classes for dark panels', () => {
    render(<Button variant="outlineInverse">Review Services</Button>);
    const button = screen.getByRole('button', { name: /Review Services/i });
    expect(button.className).toContain('bg-transparent');
    expect(button.className).toContain('text-white');
    expect(button.className).toContain('border-white/40');
    expect(button.className).toContain('hover:bg-white/10');
  });
});

describe('ITEM A: Contrast Unit Verification for Dark Panels and Mockup', () => {
  const PAIRS = [
    { name: 'white on red (primary CTA in CtaPanel)', fg: '#FFFFFF', bg: '#D4141C', min: 4.5 },
    { name: 'white on carbon (outlineInverse in CtaPanel)', fg: '#FFFFFF', bg: '#0A0A0C', min: 4.5 },
    { name: 'warn-bg on carbon (mockup [FLAG] on carbon)', fg: '#FEF3C7', bg: '#0A0A0C', min: 4.5 },
  ];

  it('asserts all CtaPanel and Mockup dark-panel pairs reach >= 4.5:1 contrast', () => {
    for (const pair of PAIRS) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      expect(
        ratio,
        `${pair.name} contrast ratio ${ratio.toFixed(2)}:1 must be >= ${pair.min}:1`
      ).toBeGreaterThanOrEqual(pair.min);
    }
  });
});
