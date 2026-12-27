import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Collect files matching .ts, .tsx, .mjs in given directories
function getFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== '.next') {
        results.push(...getFiles(fullPath));
      }
    } else if (/\.(ts|tsx|mjs)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }

  return results;
}

function countLines(content: string): number {
  if (content.length === 0) return 0;
  // If trailing newline, strip it so split('\n') does not double count an empty trailing line
  const text = content.endsWith('\n') ? content.slice(0, -1) : content;
  return text.split('\n').length;
}

// Explicit allowlist of existing oversize files with their recorded maximum line counts
const ALLOWLIST: Record<string, number> = {
  'scripts/smokeTest.ts': 837,
  'apps/web/src/tests/leadForm.test.tsx': 638,
  'apps/web/src/components/form/LeadForm.tsx': 425,
  'apps/web/src/tests/revalidateAndCsp.test.ts': 423,
  'apps/web/src/tests/staticAndContactPages.test.tsx': 352,
};

describe('ITEM C: File Size Guard (<= 300 lines)', () => {
  const workspaceRoot = path.resolve(__dirname, '../../../../');
  const scannedDirs = [
    path.resolve(workspaceRoot, 'apps/web/src'),
    path.resolve(workspaceRoot, 'e2e'),
    path.resolve(workspaceRoot, 'scripts'),
  ];

  const files = scannedDirs.flatMap((d) => getFiles(d));

  it('scans all files, prints top 15 largest files table, and enforces 300-line ceiling and allowlist limits', () => {
    const fileStats = files.map((filePath) => {
      const relPath = path.relative(workspaceRoot, filePath).replace(/\\/g, '/');
      const content = fs.readFileSync(filePath, 'utf8');
      const lines = countLines(content);
      return { path: relPath, lines };
    });

    fileStats.sort((a, b) => b.lines - a.lines);

    // Print table of 15 largest files using console.info
    const top15 = fileStats.slice(0, 15);
    console.info('\n--- TOP 15 LARGEST FILES (apps/web/src, e2e, scripts) ---');
    console.info('Rank | Lines | File');
    console.info('-----|-------|--------------------------------------------------');
    top15.forEach((item, idx) => {
      const rank = String(idx + 1).padStart(4, ' ');
      const lines = String(item.lines).padStart(5, ' ');
      console.info(`${rank} | ${lines} | ${item.path}`);
    });
    console.info('----------------------------------------------------------------\n');

    const violations: string[] = [];

    for (const item of fileStats) {
      const maxAllowed = ALLOWLIST[item.path];
      if (maxAllowed !== undefined) {
        if (item.lines > maxAllowed) {
          violations.push(
            `Allowlisted file "${item.path}" grew beyond allowed limit: ${item.lines} lines > ${maxAllowed} maximum`
          );
        }
      } else if (item.lines > 300) {
        violations.push(
          `File "${item.path}" exceeds 300 lines limit (${item.lines} lines) and is not in allowlist`
        );
      }
    }

    expect(
      violations,
      `File size violations found:\n${violations.join('\n')}`
    ).toEqual([]);
  });
});
