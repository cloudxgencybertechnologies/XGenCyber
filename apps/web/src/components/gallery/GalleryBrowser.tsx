'use client';

import React, { useState, useRef } from 'react';
import type { PublicGalleryItem, GalleryCategory } from '@site/shared';
import { GalleryCategoryLabels } from '@site/shared';
import { Lightbox } from './Lightbox';

export interface GalleryBrowserProps {
  initialItems: PublicGalleryItem[];
  availableCategories: GalleryCategory[];
}

const ITEMS_PER_PAGE = 12;

export function GalleryBrowser({
  initialItems,
  availableCategories,
}: GalleryBrowserProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const filteredItems = selectedCategory === 'all'
    ? initialItems
    : initialItems.filter((item) => item.category === selectedCategory);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * ITEMS_PER_PAGE;
  const paginatedItems = filteredItems.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const handleCategoryChange = (category: string) => {
    setSelectedCategory(category);
    setCurrentPage(1);
  };

  const openLightbox = (indexInFiltered: number, buttonEl: HTMLButtonElement) => {
    lastTriggerRef.current = buttonEl;
    setLightboxIndex(indexInFiltered);
  };

  const closeLightbox = () => {
    setLightboxIndex(null);
    lastTriggerRef.current?.focus();
  };

  return (
    <div className="w-full">
      {/* Category filter tabs */}
      {availableCategories.length > 0 && (
        <div
          role="tablist"
          aria-label="Filter gallery by category"
          className="flex flex-wrap items-center justify-center gap-2 mb-8 sm:mb-10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => handleCategoryChange('all')}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-red ${
              selectedCategory === 'all'
                ? 'bg-carbon text-surface shadow-xs'
                : 'bg-white border border-border text-ink hover:bg-surface'
            }`}
          >
            All
          </button>
          {availableCategories.map((cat) => {
            const label = GalleryCategoryLabels[cat] || cat;
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleCategoryChange(cat)}
                className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-red ${
                  isSelected
                    ? 'bg-carbon text-surface shadow-xs'
                    : 'bg-white border border-border text-ink hover:bg-surface'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* Grid: 3 cols desktop, 2 tablet, 1 mobile */}
      {paginatedItems.length === 0 ? (
        <div className="text-center py-12 text-slate text-sm">
          No photos found in this category.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {paginatedItems.map((item, idx) => {
            const overallIndex = startIndex + idx;
            const isFirstRow = idx < 3;
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => openLightbox(overallIndex, e.currentTarget)}
                aria-label={`View photo: ${item.title}`}
                className="group flex flex-col text-left bg-white rounded-xl border border-border overflow-hidden shadow-xs hover:shadow-md focus:outline-none focus:ring-2 focus:ring-red transition-all"
              >
                {/* 4:3 Crop Container */}
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface">
                  <img
                    src={item.imageUrl}
                    alt={item.altText}
                    width={item.width}
                    height={item.height}
                    loading={isFirstRow ? 'eager' : 'lazy'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-ink/0 group-hover:bg-ink/10 transition-colors" />
                </div>

                {/* Card Meta */}
                <div className="p-4 sm:p-5 flex flex-col flex-1">
                  <div className="flex items-center justify-between text-xs text-slate mb-1.5">
                    <span className="font-mono uppercase tracking-wider">
                      {GalleryCategoryLabels[item.category] || item.category}
                    </span>
                    {item.itemDate && <span>{item.itemDate}</span>}
                  </div>
                  <h3 className="text-base font-serif font-bold text-ink group-hover:text-red transition-colors line-clamp-1">
                    {item.title}
                  </h3>
                  {item.caption && (
                    <p className="mt-1 text-xs sm:text-sm text-slate line-clamp-2">
                      {item.caption}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <nav
          aria-label="Gallery pagination"
          className="flex items-center justify-center gap-2 mt-10 sm:mt-12"
        >
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={safePage <= 1}
            aria-label="Previous page"
            className="px-3 py-1.5 text-xs sm:text-sm border border-border rounded-md bg-white text-ink disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface focus:outline-none focus:ring-2 focus:ring-red"
          >
            Previous
          </button>
          <span className="text-xs sm:text-sm text-slate px-2 font-mono">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={safePage >= totalPages}
            aria-label="Next page"
            className="px-3 py-1.5 text-xs sm:text-sm border border-border rounded-md bg-white text-ink disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface focus:outline-none focus:ring-2 focus:ring-red"
          >
            Next
          </button>
        </nav>
      )}

      {/* Lightbox Dialog */}
      {lightboxIndex !== null && (
        <Lightbox
          items={filteredItems}
          currentIndex={lightboxIndex}
          isOpen={true}
          onClose={closeLightbox}
          onNavigate={(newIdx) => setLightboxIndex(newIdx)}
          triggerRef={lastTriggerRef}
        />
      )}
    </div>
  );
}

