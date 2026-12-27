'use client';

import React, { useState, useMemo } from 'react';
import { Search } from 'lucide-react';
import type { Product } from '../../lib/products';
import { PRODUCT_FILTER_GROUPS } from '../../lib/products';
import { Container } from '../ui/Container';
import { Button } from '../ui/Button';
import { ProductCard } from './ProductCard';

export interface ProductsViewProps {
  products: Product[];
}

export function ProductsView({ products }: ProductsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState('all');

  const hasPublished = products.length > 0;

  const filtered = useMemo(() => {
    return products.filter((product) => {
      // Category group filter
      if (activeGroup !== 'all') {
        const groupDef = PRODUCT_FILTER_GROUPS.find((g) => g.id === activeGroup);
        if (groupDef && (!product.category || !groupDef.categories.includes(product.category))) {
          return false;
        }
      }

      // Search keyword filter
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const words = q.split(/\s+/).filter(Boolean);
        const nameText = product.name.toLowerCase();
        const catText = (product.category || '').toLowerCase();
        const descText = product.description.toLowerCase();

        const matchesAllWords = words.every(
          (word) => nameText.includes(word) || catText.includes(word) || descText.includes(word),
        );
        if (!matchesAllWords) return false;
      }

      return true;
    });
  }, [products, activeGroup, searchQuery]);

  return (
    <main className="min-h-[60vh] py-12 sm:py-16">
      <Container>
        {/* Page Hero Header */}
        <header className="max-w-3xl mb-10">
          <h1 className="font-heading text-4xl sm:text-5xl font-extrabold text-ink tracking-tight mb-4">
            AI + Cybersecurity Solutions
          </h1>
          <p className="text-slate text-lg leading-relaxed">
            Defensive software tools, intelligence platforms, and automated security systems engineered to address modern cyber threats.
          </p>
        </header>

        {hasPublished ? (
          <div>
            {/* Search Input */}
            <div className="relative mb-6 max-w-xl">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products by name, category, or description..."
                aria-label="Search products"
                className="w-full rounded-xl border border-border bg-white px-4 py-3 pl-11 text-sm text-ink placeholder:text-slate focus:border-red focus:outline-none focus:ring-2 focus:ring-red"
              />
              <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-slate" aria-hidden="true" />
            </div>

            {/* Filter Chips */}
            <div
              className="flex flex-wrap items-center gap-2 mb-6"
              role="toolbar"
              aria-label="Filter products by category"
            >
              {PRODUCT_FILTER_GROUPS.map((group) => {
                const isActive = activeGroup === group.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => setActiveGroup(group.id)}
                    aria-pressed={isActive}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer select-none ${
                      isActive
                        ? 'bg-carbon text-white shadow-xs'
                        : 'bg-white text-slate border border-border hover:border-slate hover:text-ink'
                    }`}
                  >
                    {group.label}
                  </button>
                );
              })}
            </div>

            {/* Result Counter & Live Region */}
            <div className="text-xs text-slate mb-6 font-mono" aria-live="polite" aria-atomic="true">
              {filtered.length === products.length
                ? `Showing all ${products.length} products`
                : `Showing ${filtered.length} of ${products.length} products`}
            </div>

            {/* Product Cards Grid or Filter Empty State */}
            {filtered.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filtered.map((product) => (
                  <ProductCard key={product.slug} product={product} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-white p-8 sm:p-12 text-center my-8">
                <h2 className="font-heading text-xl font-bold text-ink mb-2">No products found</h2>
                <p className="text-slate text-sm mb-6 max-w-md mx-auto">
                  No products match your current search or filter criteria. Try adjusting your keywords or clearing the filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveGroup('all');
                  }}
                  className="inline-flex items-center justify-center font-medium font-sans text-sm rounded-btn px-4 py-2 min-h-[44px] min-w-[44px] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-red select-none bg-red text-white hover:bg-red-hover"
                >
                  Clear filters
                </button>
              </div>
            )}

            {/* Need a Custom Solution Section */}
            <section className="mt-16 sm:mt-24 rounded-2xl border border-border bg-white p-8 sm:p-12 text-center">
              <div className="max-w-2xl mx-auto">
                <h2 className="font-heading text-2xl sm:text-3xl font-bold text-ink mb-4">
                  Need a Custom Solution?
                </h2>
                <p className="text-slate text-base sm:text-lg leading-relaxed mb-8">
                  Our team designs and develops tailored cybersecurity platforms, automated workflows, and defensive security tooling to address specific organizational requirements.
                </p>
                <Button href="/contact" variant="primary" size="lg">
                  Contact our team
                </Button>
              </div>
            </section>
          </div>
        ) : (
          <div className="max-w-xl p-8 rounded-xl bg-white border border-border shadow-xs space-y-4">
            <p className="text-ink font-medium">
              Product details are being finalized.
            </p>
            <div>
              <Button href="/contact" variant="primary" size="md">
                Contact us
              </Button>
            </div>
          </div>
        )}
      </Container>
    </main>
  );
}
