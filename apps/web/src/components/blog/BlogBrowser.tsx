'use client';

import React from 'react';
import Link from '../AppLink';
import { PostCard, BlogCategoryLabels } from './PostCard';
import type { PublicPostCard, BlogCategory } from '@site/shared';

export interface BlogBrowserProps {
  posts: PublicPostCard[];
  total: number;
  currentPage: number;
  totalPages: number;
  activeCategory?: string;
  activeTag?: string;
  availableCategories: BlogCategory[];
}

export function BlogBrowser({
  posts,
  currentPage,
  totalPages,
  activeCategory,
  activeTag,
  availableCategories,
}: BlogBrowserProps): React.JSX.Element {
  function buildUrl(page: number, category?: string): string {
    const params = new URLSearchParams();
    if (page > 1) params.set('page', String(page));
    if (category) params.set('category', category);
    if (activeTag) params.set('tag', activeTag);
    const qs = params.toString();
    return qs ? `/blog?${qs}` : '/blog';
  }

  return (
    <div>
      {/* Category Filter Chips */}
      {availableCategories.length > 0 ? (
        <div className="mb-10 flex flex-wrap items-center gap-2" role="tablist" aria-label="Blog categories">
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
            All Articles
          </Link>

          {availableCategories.map((cat) => {
            const isSelected = activeCategory === cat;
            const label = BlogCategoryLabels[cat] || cat;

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

      {/* Active Tag Filter Indicator */}
      {activeTag ? (
        <div className="mb-6 flex items-center gap-2 text-sm text-ink/70">
          <span>Filtering by tag:</span>
          <span className="rounded bg-red/10 px-2 py-0.5 font-medium text-red">#{activeTag}</span>
          <Link href="/blog" className="text-xs text-red hover:underline">
            (Clear filter)
          </Link>
        </div>
      ) : null}

      {/* Posts Grid */}
      {posts.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-12 text-center">
          <p className="text-base text-ink/70">No articles found in this category.</p>
          <div className="mt-4">
            <Link
              href="/blog"
              className="text-sm font-medium text-red hover:underline focus:outline-none focus:ring-2 focus:ring-red rounded"
            >
              View all articles &rarr;
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((post) => (
            <PostCard key={post.slug} post={post} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 ? (
        <nav
          aria-label="Blog pagination"
          className="mt-12 flex items-center justify-center gap-2 border-t border-border pt-8 text-sm"
        >
          {currentPage > 1 ? (
            <Link
              href={buildUrl(currentPage - 1, activeCategory)}
              className="rounded-lg border border-border bg-surface px-3 py-1.5 font-medium text-ink hover:border-red hover:text-red"
              aria-label="Previous page"
            >
              &larr; Previous
            </Link>
          ) : null}

          <div className="flex items-center gap-1 px-2 text-ink/70">
            <span>Page</span>
            <span className="font-semibold text-ink">{currentPage}</span>
            <span>of</span>
            <span className="font-semibold text-ink">{totalPages}</span>
          </div>

          {currentPage < totalPages ? (
            <Link
              href={buildUrl(currentPage + 1, activeCategory)}
              className="rounded-lg border border-border bg-surface px-3 py-1.5 font-medium text-ink hover:border-red hover:text-red"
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
