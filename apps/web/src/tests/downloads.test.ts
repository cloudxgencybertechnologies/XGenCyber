import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  loadDownloads,
  getAvailableDownloads,
  formatFileSize,
} from '../lib/downloads';

describe('Downloads Data Layer (M12-3 ITEM B)', () => {
  it('loads 10 catalog entries with 3 published files available on disk', () => {
    const all = loadDownloads();
    expect(all).toHaveLength(10);

    const available = getAvailableDownloads();
    expect(available).toHaveLength(3);

    const availableSlugs = available.map((item) => item.slug);
    expect(availableSlugs).toEqual([
      'linux-privilege-escalation-checklist',
      'network-pentesting-lab-setup-guide',
      'incident-response-template',
    ]);

    for (const item of available) {
      expect(item.available).toBe(true);
      expect(item.sizeBytes).toBeGreaterThan(0);
      expect(item.formattedSize).toMatch(/^(37\.2|3\.6|3\.3) KB$/);
    }

    const uniqueSlugs = new Set(all.map((item) => item.slug));
    expect(uniqueSlugs.size).toBe(10);

    const unavailable = all.filter((item) => !item.available);
    expect(unavailable).toHaveLength(7);
  });

  it('loads updated catalog descriptions for checklist and incident response template (M12-3.5)', () => {
    const all = loadDownloads();
    const checklist = all.find((d) => d.slug === 'linux-privilege-escalation-checklist');
    expect(checklist?.description).toBe(
      'Defensive checklist for reviewing and hardening Linux systems against privilege escalation.',
    );

    const template = all.find((d) => d.slug === 'incident-response-template');
    expect(template?.description).toBe(
      'Fill-in template for recording and reviewing a security incident.',
    );
  });

  it('in empty directory (shipped state), getAvailableDownloads returns strictly empty', () => {
    const emptyDir = path.join(os.tmpdir(), `downloads-empty-${Date.now()}`);
    fs.mkdirSync(emptyDir, { recursive: true });
    try {
      const all = loadDownloads(emptyDir);
      expect(all.every((item) => item.available === false)).toBe(true);
      expect(getAvailableDownloads(emptyDir)).toEqual([]);
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  describe('formatFileSize', () => {
    it('formats 0 bytes, B, KB, and MB boundary values accurately', () => {
      expect(formatFileSize(0)).toBe('0 B');
      expect(formatFileSize(500)).toBe('500 B');
      expect(formatFileSize(1024)).toBe('1 KB');
      expect(formatFileSize(524288)).toBe('512 KB');
      expect(formatFileSize(2516582)).toBe('2.4 MB');
      expect(formatFileSize(10485760)).toBe('10 MB');
    });
  });

  describe('Validation & Availability with temporary fixtures', () => {
    const tmpDir = path.join(os.tmpdir(), `downloads-test-${Date.now()}`);

    beforeAll(() => {
      fs.mkdirSync(tmpDir, { recursive: true });
      // Non-empty file
      fs.writeFileSync(path.join(tmpDir, 'sample-guide.pdf'), 'PDF CONTENT 12345');
      // Empty file (0 bytes)
      fs.writeFileSync(path.join(tmpDir, 'empty-sheet.csv'), '');
    });

    afterAll(() => {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
    });

    it('derives real size, fileType, and marks available only for non-empty existing files', () => {
      const items = [
        {
          slug: 'valid-guide',
          title: 'Security Guide',
          description: 'A valid practical security guide.',
          category: 'guide',
          icon: 'document',
          file: 'sample-guide.pdf',
        },
        {
          slug: 'empty-doc',
          title: 'Empty Document',
          description: 'An empty spreadsheet.',
          category: 'checklist',
          icon: 'checklist',
          file: 'empty-sheet.csv',
        },
        {
          slug: 'missing-file',
          title: 'Missing File',
          description: 'File not on disk.',
          category: 'tool',
          icon: 'tool',
          file: 'does-not-exist.zip',
        },
      ];

      const loaded = loadDownloads(tmpDir, { items });
      expect(loaded).toHaveLength(3);

      // 1. Valid existing non-empty file
      expect(loaded[0]!.available).toBe(true);
      expect(loaded[0]!.fileType).toBe('PDF');
      expect(loaded[0]!.sizeBytes).toBeGreaterThan(0);
      expect(loaded[0]!.formattedSize).toBe('17 B');

      // 2. Empty file (size 0)
      expect(loaded[1]!.available).toBe(false);
      expect(loaded[1]!.fileType).toBe('CSV');
      expect(loaded[1]!.sizeBytes).toBe(0);

      // 3. Missing file
      expect(loaded[2]!.available).toBe(false);
      expect(loaded[2]!.fileType).toBe('ZIP');
      expect(loaded[2]!.sizeBytes).toBe(0);

      // getAvailableDownloads only includes available items and preserves order
      const available = getAvailableDownloads(tmpDir, { items });
      expect(available).toHaveLength(1);
      expect(available[0]!.slug).toBe('valid-guide');
    });

    it('rejects path traversal in file basename', () => {
      const testCases = [
        '../sample-guide.pdf',
        'sub/sample-guide.pdf',
        'sub\\sample-guide.pdf',
        '.hidden.pdf',
      ];

      for (const traversalFile of testCases) {
        expect(() =>
          loadDownloads(tmpDir, {
            items: [
              {
                slug: 'traversal-item',
                title: 'Traversal Item',
                description: 'Attempting path traversal.',
                category: 'guide',
                icon: 'document',
                file: traversalFile,
              },
            ],
          }),
        ).toThrow(/traversal/i);
      }
    });

    it('rejects extensions not in allowlist', () => {
      const forbiddenExtensions = ['script.sh', 'binary.exe', 'index.html', 'doc.bin'];
      for (const forbiddenFile of forbiddenExtensions) {
        expect(() =>
          loadDownloads(tmpDir, {
            items: [
              {
                slug: 'bad-ext',
                title: 'Bad Extension',
                description: 'Attempting invalid extension.',
                category: 'tool',
                icon: 'tool',
                file: forbiddenFile,
              },
            ],
          }),
        ).toThrow(/extension/i);
      }
    });

    it('rejects duplicate slugs', () => {
      expect(() =>
        loadDownloads(tmpDir, {
          items: [
            {
              slug: 'duplicate-slug',
              title: 'First Item',
              description: 'Desc 1',
              category: 'guide',
              icon: 'document',
              file: 'sample-guide.pdf',
            },
            {
              slug: 'duplicate-slug',
              title: 'Second Item',
              description: 'Desc 2',
              category: 'guide',
              icon: 'document',
              file: 'sample-guide.pdf',
            },
          ],
        }),
      ).toThrow(/duplicate/i);
    });

    it('rejects unknown category', () => {
      expect(() =>
        loadDownloads(tmpDir, {
          items: [
            {
              slug: 'invalid-cat',
              title: 'Invalid Category Item',
              description: 'Desc',
              category: 'unapproved-category',
              icon: 'document',
              file: 'sample-guide.pdf',
            },
          ],
        }),
      ).toThrow(/category/i);
    });

    it('rejects bracket placeholders and descriptions over 300 characters', () => {
      expect(() =>
        loadDownloads(tmpDir, {
          items: [
            {
              slug: 'bracket-item',
              title: 'Guide for [COMPANY_NAME]',
              description: 'Valid desc',
              category: 'guide',
              icon: 'document',
              file: 'sample-guide.pdf',
            },
          ],
        }),
      ).toThrow(/bracket/i);

      expect(() =>
        loadDownloads(tmpDir, {
          items: [
            {
              slug: 'long-desc-item',
              title: 'Guide',
              description: 'A'.repeat(301),
              category: 'guide',
              icon: 'document',
              file: 'sample-guide.pdf',
            },
          ],
        }),
      ).toThrow(/300/i);
    });

    it('rejects download count fields (unmeasured statistics)', () => {
      const forbiddenKeys = ['downloads', 'count', 'downloadCount'];
      for (const key of forbiddenKeys) {
        expect(() =>
          loadDownloads(tmpDir, {
            items: [
              {
                slug: 'stat-item',
                title: 'Stats Item',
                description: 'Desc',
                category: 'guide',
                icon: 'document',
                file: 'sample-guide.pdf',
                [key]: 100,
              },
            ],
          }),
        ).toThrow(/count|statistic|forbidden/i);
      }
    });
  });
});
