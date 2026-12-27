/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import type { PublicGalleryItem } from '@site/shared';
import GalleryPage, { generateMetadata } from '../app/gallery/page';
import { GalleryBrowser } from '../components/gallery/GalleryBrowser';
import * as galleryApi from '../lib/galleryApi';

vi.mock('../lib/galleryApi');

describe('Web Gallery Page and Components (M12-9)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  const sampleItems: PublicGalleryItem[] = [
    {
      id: '507f1f77bcf86cd799439011',
      title: 'Company Summit 2026',
      caption: 'Main stage opening keynote',
      altText: 'Keynote presentation on stage at annual summit',
      category: 'company-events',
      itemDate: '2026-06-15',
      sortOrder: 1,
      imageUrl: '/api/v1/public/gallery/507f1f77bcf86cd799439011/image',
      width: 1600,
      height: 900,
      aspectRatio: 1600 / 900,
    },
    {
      id: '507f1f77bcf86cd799439012',
      title: 'Security Operations Center',
      caption: 'Real-time monitoring workstations',
      altText: 'Monitoring screens displaying live network statistics',
      category: 'office',
      itemDate: '2026-05-10',
      sortOrder: 2,
      imageUrl: '/api/v1/public/gallery/507f1f77bcf86cd799439012/image',
      width: 1200,
      height: 800,
      aspectRatio: 1200 / 800,
    },
  ];

  it('generates robots: noindex when gallery is empty and index: true when populated', async () => {
    // 1. Empty gallery
    vi.mocked(galleryApi.getPublicGallery).mockResolvedValueOnce({
      ok: true,
      data: {
        data: [],
        pagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
        categories: [],
      },
    });

    const metaEmpty = await generateMetadata();
    expect(metaEmpty.robots).toEqual({ index: false, follow: false });

    // 2. Populated gallery
    vi.mocked(galleryApi.getPublicGallery).mockResolvedValueOnce({
      ok: true,
      data: {
        data: sampleItems,
        pagination: { page: 1, limit: 12, total: 2, totalPages: 1 },
        categories: ['company-events', 'office'],
      },
    });

    const metaPopulated = await generateMetadata();
    expect(metaPopulated.robots).toEqual({ index: true, follow: true });
    expect(metaPopulated.title).toBe('Gallery');
  });

  it('renders honest empty state with contact button when 0 items published', async () => {
    vi.mocked(galleryApi.getPublicGallery).mockResolvedValueOnce({
      ok: true,
      data: {
        data: [],
        pagination: { page: 1, limit: 12, total: 0, totalPages: 1 },
        categories: [],
      },
    });

    const page = await GalleryPage();
    render(page);

    expect(screen.getByRole('heading', { level: 1, name: 'Gallery' })).toBeDefined();
    expect(screen.getByText(/No gallery items available yet/i)).toBeDefined();
    const contactBtn = screen.getByRole('link', { name: /Get in touch/i });
    expect(contactBtn.getAttribute('href')).toBe('/contact');
  });

  it('renders gallery grid and allows filtering by category tabs', () => {
    render(
      <GalleryBrowser
        initialItems={sampleItems}
        availableCategories={['company-events', 'office']}
      />,
    );

    // Initial state: both items visible
    expect(screen.getByText('Company Summit 2026')).toBeDefined();
    expect(screen.getByText('Security Operations Center')).toBeDefined();

    // Category tabs present
    const allTab = screen.getByRole('tab', { name: 'All' });
    const eventsTab = screen.getByRole('tab', { name: 'Company Events' });
    const officeTab = screen.getByRole('tab', { name: 'Office' });
    expect(allTab).toBeDefined();
    expect(eventsTab).toBeDefined();
    expect(officeTab).toBeDefined();

    // Click "Office" tab
    fireEvent.click(officeTab);

    // Only Office item should remain visible
    expect(screen.queryByText('Company Summit 2026')).toBeNull();
    expect(screen.getByText('Security Operations Center')).toBeDefined();

    // Click "All" tab restores all
    fireEvent.click(allTab);
    expect(screen.getByText('Company Summit 2026')).toBeDefined();
    expect(screen.getByText('Security Operations Center')).toBeDefined();
  });
});

