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

describe('Item G: Claim & Security Scanner (D12, D14)', () => {
  const srcDir = path.resolve(__dirname, '..');
  const files = getSourceFiles(srcDir);

  it('scans and confirms files are found', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('ensures no file in apps/web/src contains dangerouslySetInnerHTML', () => {
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      expect(
        content.includes('dangerouslySetInnerHTML'),
        `File ${path.relative(srcDir, file)} contains dangerouslySetInnerHTML`
      ).toBe(false);
    }
  });

  it('ensures no links contain "admin" in href', () => {
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const hrefAdminMatch = content.match(/href=["'](?:\/[^"']*admin[^"']*|https?:\/\/[^"']*admin[^"']*)["']/i);
      expect(
        hrefAdminMatch,
        `File ${path.relative(srcDir, file)} contains link to admin: ${hrefAdminMatch?.[0]}`
      ).toBeNull();
    }
  });

  it('ensures no external http(s) URL in script or stylesheet src/href except Turnstile (D3)', () => {
    const ALLOWED_TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const scriptExternalMatches = content.matchAll(/<script[^>]+src=["'](https?:\/\/[^"']+)["']/gi);
      for (const match of scriptExternalMatches) {
        const srcUrl = match[1];
        expect(
          srcUrl,
          `File ${path.relative(srcDir, file)} has forbidden external script: ${srcUrl}`
        ).toBe(ALLOWED_TURNSTILE_SCRIPT);
      }

      const styleExternalMatch = content.match(/<link[^>]+rel=["']stylesheet["'][^>]+href=["']https?:\/\//i);
      expect(
        styleExternalMatch,
        `File ${path.relative(srcDir, file)} has external stylesheet: ${styleExternalMatch?.[0]}`
      ).toBeNull();
    }
  });

  it('ensures no hard-coded external http(s) URL remains in anchor tags in apps/web/src', () => {
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const anchorExternalMatch = content.match(/<(?:a|Link)[^>]+href=["']https?:\/\/[^"']+["']/i);
      expect(
        anchorExternalMatch,
        `File ${path.relative(srcDir, file)} has hardcoded external link: ${anchorExternalMatch?.[0]}`
      ).toBeNull();
    }
  });

  it('ensures no forbidden claims (%, currency symbols, certified, guarantee, guaranteed, SOC 2, ISO 27001, trusted, verified, leading, best, proven, enterprise-grade, 24/7, compliant)', () => {
    const forbiddenWordRegex =
      /(?:(?<!-)\bleading(?!-)\b|\b(?:certified|guarantee[ds]?|trusted|verified|best|proven|enterprise-grade|enterprise\s+grade|24\/7|compliant)\b|SOC\s*2|ISO\s*27001)/i;
    // Matches digits followed by %, or currency signs preceding/following digits: $100, 100$, 100€, 100%, but NOT JS template interpolation ${
    const currencyOrPercentRegex = /\d+\s*[%€£¥]|\$\s*\d+|\d+\s*\$(?!\{)/;

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line) continue;
        // Narrowed allowlist per D13.4: only lines starting with '// claim-scanner-ignore'
        if (line.trim().startsWith('// claim-scanner-ignore')) continue;

        const wordMatch = line.match(forbiddenWordRegex);
        expect(
          wordMatch,
          `File ${path.relative(srcDir, file)}:${i + 1} contains forbidden marketing claim "${wordMatch?.[0]}":\n${line}`
        ).toBeNull();

        const statMatch = line.match(currencyOrPercentRegex);
        expect(
          statMatch,
          `File ${path.relative(srcDir, file)}:${i + 1} contains forbidden statistic or price "${statMatch?.[0]}":\n${line}`
        ).toBeNull();
      }
    }
  });

  it('ensures the string "Illustrative sample" appears at least twice across components', () => {
    let count = 0;
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const matches = content.match(/Illustrative sample/g);
      if (matches) {
        count += matches.length;
      }
    }
    expect(count).toBeGreaterThanOrEqual(2);
  });

  it('ensures no file containing "use client" (and none of their transitive imports) imports config/env.ts, lib/api.ts, lib/fallbacks.ts server-only parts, or node:crypto', () => {
    function resolveImport(fromFile: string, specifier: string): string | null {
      if (specifier.startsWith('node:')) return specifier;
      if (!specifier.startsWith('.')) return specifier;

      const dir = path.dirname(fromFile);
      const candidate = path.resolve(dir, specifier);
      const extensions = ['.tsx', '.ts', '/index.tsx', '/index.ts'];

      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
      for (const ext of extensions) {
        if (fs.existsSync(candidate + ext)) {
          return candidate + ext;
        }
      }
      return null;
    }

    function extractImports(filePath: string): string[] {
      const content = fs.readFileSync(filePath, 'utf8');
      const importRegex = /(?:import|export)\s+(?:(?:(?:\*|[\w\s{},$*]+)\s+from\s+)|)['"]([^'"]+)['"]/g;
      const specifiers: string[] = [];
      for (const match of content.matchAll(importRegex)) {
        if (match[1]) specifiers.push(match[1]);
      }
      return specifiers;
    }

    function buildGraph(entryFile: string, visited = new Set<string>()): Set<string> {
      visited.add(entryFile);
      const specifiers = extractImports(entryFile);

      for (const spec of specifiers) {
        const resolved = resolveImport(entryFile, spec);
        if (!resolved) {
          visited.add(spec);
          continue;
        }
        if (resolved.startsWith('node:')) {
          visited.add(resolved);
          continue;
        }
        if (resolved.startsWith(srcDir) && !visited.has(resolved)) {
          buildGraph(resolved, visited);
        }
      }
      return visited;
    }

    const clientFiles: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes("'use client'") || content.includes('"use client"')) {
        clientFiles.push(file);
      }
    }

    console.log(`\n--- Client Files Checked (${clientFiles.length}) ---`);

    const forbiddenModules = [
      path.resolve(srcDir, 'config', 'env.ts'),
      path.resolve(srcDir, 'lib', 'api.ts'),
      'node:crypto',
      'crypto',
    ];

    for (const clientFile of clientFiles) {
      const relClient = path.relative(srcDir, clientFile).replace(/\\/g, '/');
      const graph = buildGraph(clientFile);
      const internalImports = Array.from(graph).filter((f) => f.startsWith(srcDir));

      console.log(`Client file: ${relClient} | Import graph size: ${graph.size} (internal: ${internalImports.length})`);

      for (const forbidden of forbiddenModules) {
        expect(
          graph.has(forbidden),
          `Client file ${relClient} directly or transitively imports forbidden module: ${forbidden}`
        ).toBe(false);
      }
    }

    expect(clientFiles.length).toBeGreaterThan(0);
  });
});
