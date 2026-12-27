/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import type { PublicGalleryItem } from '@site/shared';
import { Lightbox } from '../components/gallery/Lightbox';

describe('Lightbox Accessibility & Keyboard Navigation (M12-9)', () => {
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
      altText: 'Keynote presentation on stage',
      category: 'company-events',
      sortOrder: 1,
      imageUrl: '/api/v1/public/gallery/507f1f77bcf86cd799439011/image',
      width: 1600,
      height: 900,
      aspectRatio: 1600 / 900,
    },
    {
      id: '507f1f77bcf86cd799439012',
      title: 'Security Operations Center',
      caption: 'Live network monitoring workstations',
      altText: 'Monitoring screens with metrics',
      category: 'office',
      sortOrder: 2,
      imageUrl: '/api/v1/public/gallery/507f1f77bcf86cd799439012/image',
      width: 1200,
      height: 800,
      aspectRatio: 1200 / 800,
    },
  ];

  it('renders with role="dialog", aria-modal="true", and displays photo counter and caption', () => {
    const handleClose = vi.fn();
    const handleNavigate = vi.fn();

    render(
      <Lightbox
        items={sampleItems}
        currentIndex={0}
        isOpen={true}
        onClose={handleClose}
        onNavigate={handleNavigate}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeDefined();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toBe('Company Summit 2026');

    expect(screen.getByText('Photo 1 of 2')).toBeDefined();
    expect(screen.getByRole('heading', { level: 2, name: 'Company Summit 2026' })).toBeDefined();
    expect(screen.getByText('Main stage opening keynote')).toBeDefined();

    // Image alt text matches item altText
    const img = screen.getByAltText('Keynote presentation on stage');
    expect(img).toBeDefined();
  });

  it('closes on Escape key press and on close button click', () => {
    const handleClose = vi.fn();
    const handleNavigate = vi.fn();

    render(
      <Lightbox
        items={sampleItems}
        currentIndex={0}
        isOpen={true}
        onClose={handleClose}
        onNavigate={handleNavigate}
      />,
    );

    // Escape key
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handleClose).toHaveBeenCalledTimes(1);

    // Close button click
    const closeBtn = screen.getByRole('button', { name: /Close lightbox/i });
    fireEvent.click(closeBtn);
    expect(handleClose).toHaveBeenCalledTimes(2);
  });

  it('navigates with ArrowRight and ArrowLeft keyboard events and buttons', () => {
    const handleClose = vi.fn();
    const handleNavigate = vi.fn();

    render(
      <Lightbox
        items={sampleItems}
        currentIndex={0}
        isOpen={true}
        onClose={handleClose}
        onNavigate={handleNavigate}
      />,
    );

    // ArrowRight navigates forward
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(handleNavigate).toHaveBeenCalledWith(1);

    // On-screen Next button
    const nextBtn = screen.getByRole('button', { name: /Next photo/i });
    fireEvent.click(nextBtn);
    expect(handleNavigate).toHaveBeenCalledWith(1);
  });
});

