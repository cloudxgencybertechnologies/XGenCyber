import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { siteConfig } from '../config/site.js';

describe('Site Config and Name Integrity (D9, M12-18)', () => {
  it('exports official brand name XGenCyber Technologies and site configuration', () => {
    expect(siteConfig.siteName).toBe('XGenCyber Technologies');
    expect((siteConfig as { shortName?: string }).shortName).toBe('XGenCyber');
    expect(siteConfig.tagline).toBe('Secure Today. Safer Tomorrow.');
    expect(siteConfig.siteUrl).toBeDefined();
  });

  it('enforces that literal "XGenCyber" only appears in approved files', () => {
    const srcDir = path.resolve(__dirname, '../..');
    const allowedRelativeFiles = [
      path.normalize('src/config/site.ts'),
      path.normalize('src/components/ui/Logo.tsx'),
    ];

    function scanDir(dir: string, fileList: string[] = []): string[] {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(fullPath, fileList);
        } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
          fileList.push(fullPath);
        }
      }
      return fileList;
    }

    const files = scanDir(path.resolve(__dirname, '..'));
    const violatingFiles: string[] = [];

    for (const file of files) {
      const rel = path.relative(srcDir, file);
      // Skip test files
      if (rel.includes('tests') || rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) {
        continue;
      }
      if (allowedRelativeFiles.includes(path.normalize(rel))) {
        continue;
      }
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('XGenCyber')) {
        violatingFiles.push(rel);
      }
    }

    expect(violatingFiles).toEqual([]);
  });

  it('enforces that obsolete provisional name "Xgen" does not appear in non-test source files', () => {
    const srcDir = path.resolve(__dirname, '../..');
    function scanDir(dir: string, fileList: string[] = []): string[] {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(fullPath, fileList);
        } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
          fileList.push(fullPath);
        }
      }
      return fileList;
    }

    const files = scanDir(path.resolve(__dirname, '..'));
    const violatingFiles: string[] = [];

    for (const file of files) {
      const rel = path.relative(srcDir, file);
      if (rel.includes('tests') || rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) {
        continue;
      }
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('Xgen')) {
        violatingFiles.push(rel);
      }
    }

    expect(violatingFiles).toEqual([]);
  });

  it('enforces that [COMPANY_NAME] placeholder is not present in non-test source files', () => {
    const srcDir = path.resolve(__dirname, '../..');
    function scanDir(dir: string, fileList: string[] = []): string[] {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDir(fullPath, fileList);
        } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
          fileList.push(fullPath);
        }
      }
      return fileList;
    }

    const files = scanDir(path.resolve(__dirname, '..'));
    const violatingFiles: string[] = [];

    for (const file of files) {
      const rel = path.relative(srcDir, file);
      if (rel.includes('tests') || rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) {
        continue;
      }
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('[COMPANY_NAME]')) {
        violatingFiles.push(rel);
      }
    }

    expect(violatingFiles).toEqual([]);
  });
});
