/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { DownloadsBrowser } from '../components/downloads/DownloadsBrowser';
import { generateDownloadsMetadata } from '../app/downloads/page';
import sitemap from '../app/sitemap';

describe('Downloads Page & Components (M12-3 ITEM C)', () => {
  afterEach(cleanup);

  const fixtureDownloads = [
    {
      id: 'dl-1',
      slug: 'owasp-top-10',
      title: 'OWASP Top 10 Checklist',
      description: 'Audit checklist for web application vulnerabilities.',
      category: 'checklist' as const,
      icon: 'checklist' as const,
      file: 'owasp.pdf',
      fileType: 'PDF' as const,
      sizeBytes: 1024,
      formattedSize: '1 KB',
      available: true,
    },
    {
      id: 'dl-2',
      slug: 'linux-hardening',
      title: 'Linux Server Hardening Guide',
      description: 'Step by step guide for securing server deployments.',
      category: 'guide' as const,
      icon: 'terminal' as const,
      file: 'hardening.md',
      fileType: 'MD' as const,
      sizeBytes: 2048,
      formattedSize: '2 KB',
      available: true,
    },
    {
      id: 'dl-3',
      slug: 'incident-template',
      title: 'Incident Report Template',
      description: 'Document template for documenting security incidents.',
      category: 'template' as const,
      icon: 'document' as const,
      file: 'incident.docx',
      fileType: 'DOCX' as const,
      sizeBytes: 4096,
      formattedSize: '4 KB',
      available: true,
    },
    {
      id: 'dl-4',
      slug: 'api-security-sheet',
      title: 'API Security Cheat Sheet',
      description: 'Quick reference for securing REST and GraphQL endpoints.',
      category: 'cheat-sheet' as const,
      icon: 'shield' as const,
      file: 'api-security.pdf',
      fileType: 'PDF' as const,
      sizeBytes: 524288,
      formattedSize: '512 KB',
      available: true,
    },
  ];

  it('renders empty state when there are zero available downloads', () => {
    render(<DownloadsBrowser items={[]} />);

    // H1 check
    const h1 = screen.getByRole('heading', { level: 1, name: 'Free Downloads' });
    expect(h1).toBeDefined();

    // Eyebrow and honest copy
    expect(screen.getByText('DOWNLOAD CENTER')).toBeDefined();
    expect(screen.getByText('Free checklists, templates and reference material.')).toBeDefined();
    expect(screen.getByText('Downloads are being prepared.')).toBeDefined();

    // Contact link
    const contactLink = screen.getByRole('link', { name: 'Contact us' });
    expect(contactLink.getAttribute('href')).toBe('/contact');

    // No cards rendered
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('generates noindex, nofollow metadata when zero downloads are available', () => {
    const metaEmpty = generateDownloadsMetadata([]);
    expect(metaEmpty.robots).toEqual({ index: false, follow: false });

    const metaWithAvailable = generateDownloadsMetadata(fixtureDownloads);
    expect(metaWithAvailable.robots).toEqual({ index: true, follow: true });
  });

  it('renders available items in a responsive grid with correct heading hierarchy, badges, and plain download links', () => {
    render(<DownloadsBrowser items={fixtureDownloads} />);

    // H1 and eyebrow
    expect(screen.getByRole('heading', { level: 1, name: 'Free Downloads' })).toBeDefined();
    expect(screen.getByText('DOWNLOAD CENTER')).toBeDefined();

    // 4 items -> 4 H2 headings
    const h2s = screen.getAllByRole('heading', { level: 2 });
    expect(h2s).toHaveLength(4);
    expect(screen.getByRole('heading', { level: 2, name: 'OWASP Top 10 Checklist' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 2, name: 'Linux Server Hardening Guide' })).toBeDefined();

    // Badges and size text
    expect(screen.getAllByText('Checklist').length).toBeGreaterThan(0);
    expect(screen.getAllByText('PDF').length).toBeGreaterThan(0);
    expect(screen.getByText('1 KB')).toBeDefined();
    expect(screen.getByText('512 KB')).toBeDefined();

    // Download links: plain <a> with download attribute and API file route href
    const downloadLinks = screen.getAllByRole('link', { name: 'Download' });
    expect(downloadLinks).toHaveLength(4);
    expect(downloadLinks[0]?.getAttribute('href')).toBe('/api/v1/public/downloads/owasp-top-10/file');
    expect(downloadLinks[0]?.hasAttribute('download')).toBe(true);

    // No fake statistics / count text anywhere
    const bodyText = document.body.textContent || '';
    expect(bodyText).not.toMatch(/\b\d+\s*downloads\b/i);
    expect(bodyText).not.toMatch(/\[.*?\]/);
  });

  it('filters items interactively by search, category chip, and file type with reset', () => {
    render(<DownloadsBrowser items={fixtureDownloads} />);

    // Initially 4 resources in live status
    expect(screen.getByText('4 resources')).toBeDefined();

    // 1. Search input filter
    const searchInput = screen.getByLabelText('Search downloads');
    fireEvent.change(searchInput, { target: { value: 'Hardening' } });
    expect(screen.getByText('1 resources')).toBeDefined();
    expect(screen.getByRole('heading', { level: 2, name: 'Linux Server Hardening Guide' })).toBeDefined();
    expect(screen.queryByRole('heading', { level: 2, name: 'OWASP Top 10 Checklist' })).toBeNull();

    // Clear search
    fireEvent.change(searchInput, { target: { value: '' } });
    expect(screen.getByText('4 resources')).toBeDefined();

    // 2. Category chip filter
    const checklistChip = screen.getByRole('button', { name: 'Checklist' });
    fireEvent.click(checklistChip);
    expect(checklistChip.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('1 resources')).toBeDefined();
    expect(screen.getByRole('heading', { level: 2, name: 'OWASP Top 10 Checklist' })).toBeDefined();

    // 3. File type select filter (AND logic)
    const select = screen.getByLabelText('File type');
    fireEvent.change(select, { target: { value: 'MD' } });
    // Checklist category + MD fileType = 0 matches
    expect(screen.getByText('0 resources')).toBeDefined();
    expect(screen.getByText('No resources match your search.')).toBeDefined();

    // 4. Reset link
    const resetBtn = screen.getByRole('button', { name: 'Reset filters' });
    fireEvent.click(resetBtn);
    expect(screen.getByText('4 resources')).toBeDefined();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(4);
  });

  it('sitemap excludes /downloads when zero downloads are available', async () => {
    const map = await sitemap();
    const hasDownloads = map.some((entry) => entry.url.endsWith('/downloads'));
    expect(hasDownloads).toBe(false);
  });
});
