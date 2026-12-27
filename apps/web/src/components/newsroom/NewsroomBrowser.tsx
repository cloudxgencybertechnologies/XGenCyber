'use client';

import React from 'react';
import Link from '../AppLink';
import { NewsItemCard } from './NewsItemCard';
import {
  type PublicNewsItem,
  type NewsCategory,
  NewsCategoryLabels,
} from '@site/shared';

export interface NewsroomBrowserProps {
  items: PublicNewsItem[];
  total: number;
  currentPage: number;
  totalPages: number;
  activeCategory?: string;
  availableCategories: NewsCategory[];
}

export function NewsroomBrowser({
  items,
  currentPage,
  totalPages,
  activeCategory,
  availableCategories,
}: NewsroomBrowserProps): React.JSX.Element {
  function buildUrl(page: number, category?: string): string {
    const params = new URLSearchParams();
    if (page > 1) params.set('page', String(page));
    if (category) params.set('category', category);
    const qs = params.toString();
    return qs ? `/newsroom?${qs}` : '/newsroom';
  }

  return (
    <div>
      {/* Category Filter Chips */}
      {availableCategories.length > 0 ? (
        <div
          className="mb-8 flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="News categories"
        >
          <Link
            href={buildUrl(1, undefined)}
            role="tab"
            aria-selected={!activeCategory}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
              !activeCategory
                ? 'bg-red text-white shadow-sm'
                : 'border border-border bg-white text-ink/75 hover:bg-surface hover:text-ink'
            }`}
          >
            All Updates
          </Link>

          {availableCategories.map((cat) => {
            const isSelected = activeCategory === cat;
            const label = NewsCategoryLabels[cat] || cat;

            return (
              <Link
                key={cat}
                href={buildUrl(1, isSelected ? undefined : cat)}
                role="tab"
                aria-selected={isSelected}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  isSelected
                    ? 'bg-red text-white shadow-sm'
                    : 'border border-border bg-white text-ink/75 hover:bg-surface hover:text-ink'
                }`}
              >
                {label}
              </Link>
            );
          })}
        </div>
      ) : null}

      {/* Editorial Note */}
      <div className="mb-8 flex items-start gap-3 rounded-lg border border-border/80 bg-silver-soft/20 p-4 text-xs sm:text-sm text-slate">
        <svg
          className="h-5 w-5 shrink-0 text-red mt-0.5"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
        <p className="leading-relaxed">
          Summaries are written by our team. Follow the link for the original article.
        </p>
      </div>

      {/* News Feed Grid */}
      {items.length === 0 ? (
        <div className="rounded-xl border border-border bg-white p-12 text-center">
          <p className="text-base text-slate">No news items found in this category.</p>
          <div className="mt-4">
            <Link
              href="/newsroom"
              className="text-sm font-medium text-red hover:underline focus:outline-none focus:ring-2 focus:ring-red rounded"
            >
              View all updates &rarr;
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {items.map((item) => (
            <NewsItemCard key={item.slug} item={item} />
          ))}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 ? (
        <nav
          aria-label="Newsroom pagination"
          className="mt-12 flex items-center justify-center gap-2 border-t border-border pt-8 text-sm"
        >
          {currentPage > 1 ? (
            <Link
              href={buildUrl(currentPage - 1, activeCategory)}
              className="rounded-lg border border-border bg-white px-3 py-1.5 font-medium text-ink hover:border-red hover:text-red"
              aria-label="Previous page"
            >
              &larr; Previous
            </Link>
          ) : null}

          <div className="flex items-center gap-1 px-2 text-slate">
            <span>Page</span>
            <span className="font-semibold text-ink">{currentPage}</span>
            <span>of</span>
            <span className="font-semibold text-ink">{totalPages}</span>
          </div>

          {currentPage < totalPages ? (
            <Link
              href={buildUrl(currentPage + 1, activeCategory)}
              className="rounded-lg border border-border bg-white px-3 py-1.5 font-medium text-ink hover:border-red hover:text-red"
              aria-label="Next page"
            >
              Next &rarr;
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
