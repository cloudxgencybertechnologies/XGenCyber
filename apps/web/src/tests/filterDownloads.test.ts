import { describe, it, expect } from 'vitest';
import type { DownloadItem } from '../lib/downloads';
import { filterDownloads } from '../lib/filterDownloads';

describe('filterDownloads (M12-3 ITEM B)', () => {
  const fixtureItems: DownloadItem[] = [
    {
      slug: 'owasp-top-10',
      title: 'OWASP Top 10 Checklist',
      description: 'Comprehensive audit checklist for web application vulnerabilities.',
      category: 'checklist',
      icon: 'checklist',
      file: 'owasp.pdf',
      fileType: 'PDF',
      sizeBytes: 1024,
      formattedSize: '1 KB',
      available: true,
    },
    {
      slug: 'linux-hardening',
      title: 'Linux Server Hardening Guide',
      description: 'Step by step guide for securing Ubuntu and Debian systems.',
      category: 'guide',
      icon: 'terminal',
      file: 'hardening.md',
      fileType: 'MD',
      sizeBytes: 2048,
      formattedSize: '2 KB',
      available: true,
    },
    {
      slug: 'incident-template',
      title: 'Incident Response Report Template',
      description: 'Document template for documenting security breaches and post-mortems.',
      category: 'template',
      icon: 'document',
      file: 'incident.docx',
      fileType: 'DOCX',
      sizeBytes: 4096,
      formattedSize: '4 KB',
      available: true,
    },
  ];

  it('returns all items when criteria is empty or all', () => {
    expect(filterDownloads(fixtureItems, {})).toHaveLength(3);
    expect(filterDownloads(fixtureItems, { category: 'all', fileType: 'all', query: '  ' })).toHaveLength(3);
  });

  it('filters by case-insensitive query in title or description with trimming', () => {
    const resTitle = filterDownloads(fixtureItems, { query: '  Hardening  ' });
    expect(resTitle).toHaveLength(1);
    expect(resTitle[0]!.slug).toBe('linux-hardening');

    const resDesc = filterDownloads(fixtureItems, { query: 'post-mortems' });
    expect(resDesc).toHaveLength(1);
    expect(resDesc[0]!.slug).toBe('incident-template');
  });

  it('filters by category and fileType', () => {
    const byCat = filterDownloads(fixtureItems, { category: 'checklist' });
    expect(byCat).toHaveLength(1);
    expect(byCat[0]!.slug).toBe('owasp-top-10');

    const byType = filterDownloads(fixtureItems, { fileType: 'MD' });
    expect(byType).toHaveLength(1);
    expect(byType[0]!.slug).toBe('linux-hardening');
  });

  it('combines query, category, and fileType with AND logic', () => {
    const match = filterDownloads(fixtureItems, {
      query: 'checklist',
      category: 'checklist',
      fileType: 'PDF',
    });
    expect(match).toHaveLength(1);
    expect(match[0]!.slug).toBe('owasp-top-10');

    const noMatch = filterDownloads(fixtureItems, {
      query: 'checklist',
      category: 'guide',
      fileType: 'PDF',
    });
    expect(noMatch).toEqual([]);
  });
});
