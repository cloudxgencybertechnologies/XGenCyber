import React from 'react';
import type { Metadata } from 'next';
import { siteConfig } from '../../config/site';
import { getPublishedProducts, type Product } from '../../lib/products';
import { ProductsView } from '../../components/products/ProductsView';

export function generateProductsMetadata(products: Product[]): Metadata {
  const isIndexable = products.length > 0;

  return {
    title: 'Products',
    description: `Defensive software tools, intelligence platforms, and automated security systems from ${siteConfig.siteName}.`,
    alternates: {
      canonical: `${siteConfig.siteUrl}/products`,
    },
    robots: isIndexable
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      title: 'Products',
      description: `Defensive software tools, intelligence platforms, and automated security systems from ${siteConfig.siteName}.`,
      url: `${siteConfig.siteUrl}/products`,
      type: 'website',
    },
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const published = getPublishedProducts();
  return generateProductsMetadata(published);
}

export default async function ProductsPage() {
  const published = getPublishedProducts();
  return <ProductsView products={published} />;
}
