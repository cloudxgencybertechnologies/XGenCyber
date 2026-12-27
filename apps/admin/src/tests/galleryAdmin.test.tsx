import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { GalleryPage } from '../pages/GalleryPage.js';
import type { GalleryItem } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Admin Gallery Management UI (M12-9)', () => {
  const originalFetch = globalThis.fetch;

  const mockGalleryItems: GalleryItem[] = [
    {
      id: '507f1f77bcf86cd799439011',
      title: 'Annual Keynote 2026',
      caption: 'Main stage opening address',
      altText: 'Keynote presentation on main stage',
      category: 'company-events',
      itemDate: '2026-06-15',
      sortOrder: 1,
      status: 'published',
      showsPeople: true,
      peoplePermissionConfirmed: true,
      peoplePermissionNote: 'Signed consent forms in HR archive',
      image: {
        storedName: 'photo-1.jpg',
        ext: '.jpg',
        mime: 'image/jpeg',
        sizeBytes: 204800,
        sha256: 'a'.repeat(64),
        width: 1600,
        height: 1200,
        alt: 'Keynote presentation on main stage',
      },
      createdAt: new Date('2026-06-15T10:00:00.000Z'),
      updatedAt: new Date('2026-06-15T10:00:00.000Z'),
    },
    {
      id: '507f1f77bcf86cd799439012',
      title: 'Security Operations Floor',
      caption: 'Live network monitoring center',
      altText: null,
      category: 'office',
      itemDate: '2026-05-10',
      sortOrder: 2,
      status: 'draft',
      showsPeople: false,
      peoplePermissionConfirmed: false,
      peoplePermissionNote: null,
      image: null,
      createdAt: new Date('2026-05-10T10:00:00.000Z'),
      updatedAt: new Date('2026-05-10T10:00:00.000Z'),
    },
  ];

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const renderGalleryPage = () => {
    return render(
      <MemoryRouter initialEntries={['/gallery']}>
        <Routes>
          <Route path="/gallery" element={<GalleryPage />} />
        </Routes>
      </MemoryRouter>,
    );
  };

  it('renders gallery table with title, category, status, and dimensions', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/gallery')) {
        return Promise.resolve(new Response(JSON.stringify({ data: mockGalleryItems, total: 2 }), { status: 200 }));
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderGalleryPage();

    await waitFor(() => {
      expect(screen.getByText('Annual Keynote 2026')).toBeDefined();
      expect(screen.getByText('Security Operations Floor')).toBeDefined();
    });

    expect(screen.getAllByText('Company Events').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Published').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Draft').length).toBeGreaterThan(0);
    expect(screen.getByText('1600×1200px · 200KB')).toBeDefined();
  });

  it('prevents publishing when an item has no image and displays clear validation error', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/gallery')) {
        return Promise.resolve(new Response(JSON.stringify({ data: mockGalleryItems, total: 2 }), { status: 200 }));
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderGalleryPage();

    await waitFor(() => {
      expect(screen.getByText('Security Operations Floor')).toBeDefined();
    });

    // The draft item has no image, find its Publish button
    const publishButtons = screen.getAllByRole('button', { name: /^Publish$/i });
    expect(publishButtons.length).toBeGreaterThan(0);
    fireEvent.click(publishButtons[0]!);

    // Should display alert explaining why publish is refused
    await waitFor(() => {
      expect(screen.getByText(/Cannot publish:.*image is required/i)).toBeDefined();
    });
  });

  it('opens confirmation modal and unpublishes item when confirmed', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/publish') || url.includes('/unpublish')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: { ...mockGalleryItems[0], status: 'draft' } }), { status: 200 }),
        );
      }
      if (url.includes('/api/v1/admin/gallery')) {
        return Promise.resolve(new Response(JSON.stringify({ data: mockGalleryItems, total: 2 }), { status: 200 }));
      }
      return Promise.reject(new Error(`Unhandled: ${url}`));
    });

    renderGalleryPage();

    await waitFor(() => {
      expect(screen.getByText('Annual Keynote 2026')).toBeDefined();
    });

    const unpublishBtn = screen.getByRole('button', { name: /^Unpublish$/i });
    fireEvent.click(unpublishBtn);

    // Modal pops up
    expect(screen.getByText(/Unpublish "Annual Keynote 2026"/i)).toBeDefined();

    const confirmBtns = screen.getAllByRole('button', { name: /^Unpublish$/i });
    const modalConfirmBtn = confirmBtns[confirmBtns.length - 1]!;
    fireEvent.click(modalConfirmBtn);

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/unpublish'),
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  it('opens create modal when clicking Add Photo', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/gallery')) {
        return Promise.resolve(new Response(JSON.stringify({ data: [], total: 0 }), { status: 200 }));
      }
      return Promise.reject(new Error(`Unhandled: ${url}`));
    });

    renderGalleryPage();

    await waitFor(() => {
      expect(screen.getByText('No gallery items found.')).toBeDefined();
    });

    const addBtn = screen.getByRole('button', { name: /Add Photo/i });
    fireEvent.click(addBtn);

    expect(screen.getByRole('dialog')).toBeDefined();
    expect(screen.getByText('Add Gallery Photo')).toBeDefined();
  });
});
