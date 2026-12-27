import { describe, it, expect } from 'vitest';
import {
  loadProducts,
  getPublishedProducts,
  getProductBySlug,
  statusLabel,
  type Product,
} from '../lib/products';
import { PRODUCT_ICON_MAP } from '../lib/productIcons';

describe('Products Data Layer (M12-2 ITEM B)', () => {
  it('loads exactly 25 products from the shipped products.json', () => {
    const products = loadProducts();
    expect(products.length).toBe(25);
  });

  it('enforces unique kebab-case slugs for all products', () => {
    const products = loadProducts();
    const slugs = products.map((p) => p.slug);
    const uniqueSlugs = new Set(slugs);
    expect(uniqueSlugs.size).toBe(25);

    const kebabRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    for (const slug of slugs) {
      expect(slug).toMatch(kebabRegex);
    }
  });

  it('validates status is in allowed set ("available", "beta", "in-development", null)', () => {
    const products = loadProducts();
    const allowedStatuses = new Set(['available', 'beta', 'in-development', null]);
    for (const product of products) {
      expect(allowedStatuses.has(product.status)).toBe(true);
    }
  });

  it('validates cta is in allowed set ("contact", "demo")', () => {
    const products = loadProducts();
    const allowedCtas = new Set(['contact', 'demo']);
    for (const product of products) {
      expect(allowedCtas.has(product.cta)).toBe(true);
    }
  });

  it('validates every product icon exists in the PRODUCT_ICON_MAP', () => {
    const products = loadProducts();
    for (const product of products) {
      expect(product.icon in PRODUCT_ICON_MAP).toBe(true);
      expect(PRODUCT_ICON_MAP[product.icon as keyof typeof PRODUCT_ICON_MAP]).toBeDefined();
    }
  });

  it('validates descriptions are non-empty, <= 400 chars, with no bracket placeholders', () => {
    const products = loadProducts();
    for (const product of products) {
      expect(product.description.trim().length).toBeGreaterThan(0);
      expect(product.description.length).toBeLessThanOrEqual(400);
      expect(product.description).not.toMatch(/\[.*?\]/);
      expect(product.name.trim().length).toBeGreaterThan(0);
      expect(product.name).not.toMatch(/\[.*?\]/);
    }
  });

  it('getPublishedProducts() returns exactly the 15 published portfolio products', () => {
    const published = getPublishedProducts();
    expect(published.length).toBe(15);
    for (const prod of published) {
      expect(prod.status).toBe('in-development');
      expect(prod.category).toBeDefined();
      expect(prod.isDraftDescription).toBe(true);
    }
  });

  it('filters published products correctly and preserves order with a fixture', () => {
    const fixture: Product[] = [
      {
        slug: 'prod-one',
        name: 'Product One',
        description: 'First test product',
        status: 'available',
        cta: 'contact',
        icon: 'radar',
      },
      {
        slug: 'prod-two',
        name: 'Product Two',
        description: 'Second test product',
        status: null,
        cta: 'demo',
        icon: 'workflow',
      },
      {
        slug: 'prod-three',
        name: 'Product Three',
        description: 'Third test product',
        status: 'beta',
        cta: 'contact',
        icon: 'scan',
      },
      {
        slug: 'prod-four',
        name: 'Product Four',
        description: 'Fourth test product',
        status: 'in-development',
        cta: 'demo',
        icon: 'mail',
      },
    ];

    const published = getPublishedProducts(fixture);
    expect(published.length).toBe(3);
    expect(published.map((p) => p.slug)).toEqual(['prod-one', 'prod-three', 'prod-four']);
    expect(published.map((p) => p.status)).toEqual(['available', 'beta', 'in-development']);
  });

  it('getProductBySlug() finds product by slug or returns undefined', () => {
    const prod = getProductBySlug('threat-intelligence-platform');
    expect(prod).toBeDefined();
    expect(prod?.name).toBe('Threat Intelligence Platform');

    const nonexistent = getProductBySlug('nonexistent-slug');
    expect(nonexistent).toBeUndefined();
  });

  it('statusLabel() maps statuses to human labels', () => {
    expect(statusLabel('available')).toBe('Available');
    expect(statusLabel('beta')).toBe('Beta');
    expect(statusLabel('in-development')).toBe('In development');
  });
});
