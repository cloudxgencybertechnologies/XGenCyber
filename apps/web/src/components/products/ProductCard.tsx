import React from 'react';
import { ArrowRight } from 'lucide-react';
import Link from '../AppLink';
import type { Product } from '../../lib/products';
import { getProductIcon } from '../../lib/productIcons';

export interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const IconComponent = getProductIcon(product.icon);
  const ctaHref = `/contact?product=${encodeURIComponent(product.slug)}`;

  return (
    <article className="flex flex-col justify-between p-6 rounded-xl bg-white border border-border shadow-xs hover:border-slate/40 transition-all hover:shadow-md group">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div
            className="w-10 h-10 rounded-lg bg-silver-soft flex items-center justify-center text-red group-hover:bg-red group-hover:text-white transition-colors"
            aria-hidden="true"
          >
            <IconComponent className="w-5 h-5" />
          </div>
          {product.category && (
            <span className="text-xs font-mono font-medium text-slate uppercase tracking-wider bg-surface px-2 py-0.5 rounded border border-border/60">
              {product.category}
            </span>
          )}
        </div>

        <h2 className="font-heading text-xl font-bold text-ink mb-2 group-hover:text-red transition-colors">
          {product.name}
        </h2>

        <p className="text-slate text-sm leading-relaxed mb-6">
          {product.description}
        </p>
      </div>

      <div className="pt-2 mt-auto">
        <Link
          href={ctaHref}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-red group-hover:gap-2.5 transition-all focus:outline-none focus:ring-2 focus:ring-red focus:ring-offset-2 rounded"
        >
          <span>Enquire about this product</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
