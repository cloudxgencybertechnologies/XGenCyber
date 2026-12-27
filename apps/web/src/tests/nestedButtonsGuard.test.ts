import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

function walkDir(dir: string): string[] {
  let results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(walkDir(fullPath));
    } else if (entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx')) {
      results.push(fullPath);
    }
  }
  return results;
}

// Zero allowlisted files: no nested interactive elements across the entire web app
const ALLOWLISTED_FILES = new Set<string>([]);

describe('M11-2.2 ITEM A: Nested Interactive Elements Guard Test', () => {
  it('ensures no <Link>, <a>, or <AppLink> wraps a <Button> across non-test .tsx files', () => {
    const srcDir = path.resolve(__dirname, '..');
    const tsxFiles = walkDir(srcDir);
    const pattern =
      /<(?:Link|AppLink|a)\b[^>]*>(?:(?!<\/(?:Link|AppLink|a)>)[\s\S])*?<Button\b[\s\S]*?<\/(?:Link|AppLink|a)>/g;

    const violations: { file: string; matchCount: number; snippets: string[] }[] = [];

    for (const filePath of tsxFiles) {
      const relPath = path
        .relative(path.resolve(__dirname, '../../../..'), filePath)
        .replace(/\\/g, '/');

      if (ALLOWLISTED_FILES.has(relPath)) {
        continue;
      }

      const content = fs.readFileSync(filePath, 'utf8');
      const matches = content.match(pattern);
      if (matches && matches.length > 0) {
        violations.push({
          file: relPath,
          matchCount: matches.length,
          snippets: matches.map((m) => m.replace(/\s+/g, ' ').trim().slice(0, 100)),
        });
      }
    }

    const failureMessage =
      `Found ${violations.reduce((sum, v) => sum + v.matchCount, 0)} nested interactive element violation(s) across ${violations.length} file(s):\n` +
      violations
        .map(
          (v) =>
            `  - ${v.file} (${v.matchCount} violation${v.matchCount > 1 ? 's' : ''}):\n` +
            v.snippets.map((s) => `      * ${s}`).join('\n')
        )
        .join('\n');

    expect(violations, failureMessage).toEqual([]);
  });
});
