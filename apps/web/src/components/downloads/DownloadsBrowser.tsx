'use client';

import React, { useState, useMemo } from 'react';
import type { PublicDownloadItem } from '@site/shared';
import { filterDownloads } from '../../lib/filterDownloads';
import { Container } from '../ui/Container';
import { Button } from '../ui/Button';
import { DownloadCard, formatCategoryLabel } from './DownloadCard';

export interface DownloadsBrowserProps {
  items: (PublicDownloadItem & { icon?: string; file?: string })[];
}

export function DownloadsBrowser({ items }: DownloadsBrowserProps) {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedFileType, setSelectedFileType] = useState('all');

  const hasItems = items.length > 0;

  // Extract unique categories and file types present only among available items
  const presentCategories = useMemo(() => {
    return Array.from(new Set(items.map((i) => i.category)));
  }, [items]);

  const presentFileTypes = useMemo(() => {
    return Array.from(new Set(items.map((i) => i.fileType)));
  }, [items]);

  // Compute filtered items
  const filteredItems = useMemo(() => {
    return filterDownloads(items, {
      query,
      category: selectedCategory,
      fileType: selectedFileType,
    });
  }, [items, query, selectedCategory, selectedFileType]);

  const handleReset = () => {
    setQuery('');
    setSelectedCategory('all');
    setSelectedFileType('all');
  };

  return (
    <main className="min-h-[60vh] py-12 sm:py-16">
      <Container>
        {/* Page Header */}
        <header className="max-w-3xl mb-10">
          <p className="font-mono text-xs uppercase tracking-wider text-red font-semibold mb-2">
            DOWNLOAD CENTER
          </p>
          <h1 className="font-heading text-4xl sm:text-5xl font-extrabold text-ink tracking-tight mb-4">
            Free Downloads
          </h1>
          <p className="text-slate text-lg leading-relaxed">
            Free checklists, templates and reference material.
          </p>
        </header>

        {!hasItems ? (
          /* Shipped Empty State */
          <div className="max-w-xl p-8 rounded-xl bg-white border border-border shadow-xs space-y-4">
            <p className="text-ink font-medium">
              Downloads are being prepared.
            </p>
            <div>
              <Button href="/contact" variant="primary" size="md">
                Contact us
              </Button>
            </div>
          </div>
        ) : (
          /* Populated Browser & Filter Controls */
          <div className="space-y-8">
            <div className="p-6 rounded-xl bg-white border border-border shadow-xs space-y-6">
              {/* Search Input */}
              <div className="max-w-md">
                <label
                  htmlFor="download-search"
                  className="block text-sm font-medium text-ink mb-1.5"
                >
                  Search downloads
                </label>
                <input
                  id="download-search"
                  type="search"
                  placeholder="Search downloads..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full rounded-btn border border-border bg-white px-3.5 py-2 text-sm text-ink placeholder:text-slate/60 focus-visible:outline-2 focus-visible:outline-red transition-colors"
                />
              </div>

              {/* Filter Row: Category Chips and File Type Select */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pt-2 border-t border-border/60">
                {/* Category Chips */}
                <div>
                  <span className="block text-xs font-mono uppercase tracking-wider text-slate mb-2 font-semibold">
                    Category
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-pressed={selectedCategory === 'all'}
                      onClick={() => setSelectedCategory('all')}
                      className={`px-3 py-1.5 rounded-btn text-xs font-medium font-sans transition-colors focus-visible:outline-2 focus-visible:outline-red min-h-[36px] ${
                        selectedCategory === 'all'
                          ? 'bg-ink text-white'
                          : 'bg-border/40 text-slate hover:bg-border/70 hover:text-ink'
                      }`}
                    >
                      All
                    </button>
                    {presentCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={selectedCategory === cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-3 py-1.5 rounded-btn text-xs font-medium font-sans transition-colors focus-visible:outline-2 focus-visible:outline-red min-h-[36px] ${
                          selectedCategory === cat
                            ? 'bg-ink text-white'
                            : 'bg-border/40 text-slate hover:bg-border/70 hover:text-ink'
                        }`}
                      >
                        {formatCategoryLabel(cat)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* File Type Select */}
                <div className="min-w-[140px]">
                  <label
                    htmlFor="download-file-type"
                    className="block text-xs font-mono uppercase tracking-wider text-slate mb-2 font-semibold"
                  >
                    File type
                  </label>
                  <select
                    id="download-file-type"
                    value={selectedFileType}
                    onChange={(e) => setSelectedFileType(e.target.value)}
                    className="w-full rounded-btn border border-border bg-white px-3 py-1.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-red min-h-[36px]"
                  >
                    <option value="all">All types</option>
                    {presentFileTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Polite Aria Live Count */}
            <div
              aria-live="polite"
              className="text-sm text-slate font-medium px-1"
            >
              {filteredItems.length} resources
            </div>

            {/* Results Grid or Empty Filter Match */}
            {filteredItems.length === 0 ? (
              <div className="rounded-xl border border-border bg-white p-12 text-center space-y-4">
                <p className="text-ink font-medium text-base">
                  No resources match your search.
                </p>
                <div>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center text-sm font-semibold text-red hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-red"
                  >
                    Reset filters
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {filteredItems.map((item) => (
                  <DownloadCard key={item.slug} item={item} />
                ))}
              </div>
            )}
          </div>
        )}
      </Container>
    </main>
  );
}
