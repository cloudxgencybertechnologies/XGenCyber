import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

function getAllSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== 'dist') {
        files.push(...getAllSourceFiles(fullPath));
      }
    } else if (/\.(tsx?|jsx?|html|css)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

describe('Admin Security & Invariant Tests (D4, D10, SEC-052, SEC-056)', () => {
  const srcDir = fs.existsSync(path.resolve(process.cwd(), 'src'))
    ? path.resolve(process.cwd(), 'src')
    : path.resolve(process.cwd(), 'apps/admin/src');
  const files = getAllSourceFiles(srcDir);

  it('no inline style={{ attributes in apps/admin/src (D4)', () => {
    const violations: Array<{ file: string; line: number; content: string }> = [];

    for (const file of files) {
      if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue;
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line: string, index: number) => {
        if (line.includes('style={{')) {
          violations.push({ file: path.relative(srcDir, file), line: index + 1, content: line.trim() });
        }
      });
    }

    expect(violations).toEqual([]);
  });

  it('no dangerouslySetInnerHTML in apps/admin/src', () => {
    const violations: Array<{ file: string; line: number }> = [];

    for (const file of files) {
      if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue;
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line: string, index: number) => {
        if (line.includes('dangerouslySetInnerHTML')) {
          violations.push({ file: path.relative(srcDir, file), line: index + 1 });
        }
      });
    }

    expect(violations).toEqual([]);
  });

  it('no storage writes (localStorage, sessionStorage, document.cookie) in apps/admin/src (D10)', () => {
    const violations: Array<{ file: string; line: number; term: string }> = [];
    const forbidden = ['localStorage', 'sessionStorage', 'document.cookie'];

    for (const file of files) {
      if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue;
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line: string, index: number) => {
        for (const term of forbidden) {
          if (line.includes(term)) {
            violations.push({ file: path.relative(srcDir, file), line: index + 1, term });
          }
        }
      });
    }

    expect(violations).toEqual([]);
  });

  it('imports only allowed font weights in apps/admin/src/index.css (Inter 400, 500, 600, 700; JetBrains Mono 400, 500)', () => {
    const cssContent = fs.readFileSync(path.join(srcDir, 'index.css'), 'utf8');
    const importLines = cssContent
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.startsWith('@import "@fontsource/'));

    expect(importLines).toEqual([
      '@import "@fontsource/inter/latin-400.css";',
      '@import "@fontsource/inter/latin-500.css";',
      '@import "@fontsource/inter/latin-600.css";',
      '@import "@fontsource/inter/latin-700.css";',
      '@import "@fontsource/jetbrains-mono/latin-400.css";',
      '@import "@fontsource/jetbrains-mono/latin-500.css";',
    ]);
  });

  it('no raw palette classes (slate-*, emerald-*, amber-*, rose-*, sky-*, gray-*, zinc-*) in apps/admin/src', () => {
    const rawColorRegex = /\b(slate-\d+|emerald-|amber-|rose-|sky-|gray-|zinc-)/;
    const violations: Array<{ file: string; line: number; match: string }> = [];

    for (const file of files) {
      if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue;
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line: string, index: number) => {
        const match = line.match(rawColorRegex);
        if (match) {
          violations.push({ file: path.relative(srcDir, file), line: index + 1, match: match[0] });
        }
      });
    }

    expect(violations).toEqual([]);
  });

  it('no <main wrapper in ServiceFormPage (AppShell already provides main element)', () => {
    const pagesDir = path.join(srcDir, 'pages');
    const pageFiles = getAllSourceFiles(pagesDir).filter((f) => f.includes('ServiceForm'));
    const violations: Array<{ file: string; line: number }> = [];

    for (const file of pageFiles) {
      if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue;
      const content = fs.readFileSync(file, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line: string, index: number) => {
        if (/<main\b/.test(line)) {
          violations.push({ file: path.relative(srcDir, file), line: index + 1 });
        }
      });
    }

    expect(violations).toEqual([]);
  });

  it('apps/admin/index.html includes robots noindex, nofollow and has no inline scripts or styles (SEC-056)', () => {
    const indexPath = fs.existsSync(path.resolve(process.cwd(), 'index.html'))
      ? path.resolve(process.cwd(), 'index.html')
      : path.resolve(process.cwd(), 'apps/admin/index.html');

    const htmlContent = fs.readFileSync(indexPath, 'utf8');

    expect(htmlContent).toMatch(/<meta\s+name=["']robots["']\s+content=["']noindex,\s*nofollow["']/i);
    expect(htmlContent).toMatch(/<meta\s+name=["']referrer["']\s+content=["']no-referrer["']/i);

    // No inline <script> blocks (only module scripts with src)
    const scriptMatches = htmlContent.match(/<script\b[^>]*>([\s\S]*?)<\/script>/gi) || [];
    for (const tag of scriptMatches) {
      expect(tag).toMatch(/\ssrc=["'][^"']+["']/);
      const innerContent = tag.replace(/<script\b[^>]*>|<\/script>/gi, '').trim();
      expect(innerContent).toBe('');
    }

    // No inline <style> tags or style attributes
    expect(htmlContent.includes('<style')).toBe(false);
    expect(htmlContent).not.toMatch(/\sstyle=["'][^"']*["']/i);
  });

  it('admin entrypoint configures z.config({ jitless: true }) and bundle avoids unguarded CSP evaluation (SEC-052)', () => {
    const mainPath = fs.existsSync(path.resolve(process.cwd(), 'src/main.tsx'))
      ? path.resolve(process.cwd(), 'src/main.tsx')
      : path.resolve(process.cwd(), 'apps/admin/src/main.tsx');

    const mainContent = fs.readFileSync(mainPath, 'utf8');
    expect(mainContent).toMatch(/z\.config\(\{\s*jitless:\s*true\s*\}\)/);

    const distAssetsDir = fs.existsSync(path.resolve(process.cwd(), 'dist/assets'))
      ? path.resolve(process.cwd(), 'dist/assets')
      : path.resolve(process.cwd(), 'apps/admin/dist/assets');

    if (fs.existsSync(distAssetsDir)) {
      const jsFiles = fs.readdirSync(distAssetsDir).filter((file: string) => file.endsWith('.js'));
      for (const file of jsFiles) {
        const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
        const evalMatches = content.match(/\beval\(|new\s+Function\(/g) || [];
        if (evalMatches.length > 0) {
          expect(content).toMatch(/jitless/);
          expect(content).toMatch(/Function\s*\(\s*["']["']\s*\)/);
        }
      }
    }
  });
});

