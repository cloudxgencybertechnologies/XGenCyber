/** @vitest-environment jsdom */
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { getPublishedProducts } from '../lib/products';
import { ProductCard } from '../components/products/ProductCard';
import { ProductsView } from '../components/products/ProductsView';
import { generateProductsMetadata } from '../app/products/page';
import sitemap from '../app/sitemap';
import { companyMenu } from '../lib/navMenus';

describe('Products Page & Components (M12-7)', () => {
  afterEach(cleanup);

  const publishedProducts = getPublishedProducts();

  it('renders all 15 published portfolio products with exact names', () => {
    render(<ProductsView products={publishedProducts} />);

    // H1 check
    expect(screen.getByRole('heading', { level: 1, name: 'AI + Cybersecurity Solutions' })).toBeDefined();

    // Verify all 15 exact product headings
    const expectedNames = [
      'Threat Intelligence Platform',
      'SOC Automation Suite',
      'AI Malware Detector',
      'AI Phishing Detection System',
      'Dark Web Monitoring Platform',
      'Threat Hunting Dashboard',
      'Incident Response Platform',
      'Digital Forensics Toolkit',
      'Endpoint Monitoring System',
      'Password Audit Tool',
      'Secure File Encryption',
      'AI Chat Security Assistant',
      'Cyber Risk Assessment Platform',
      'Vulnerability Scanner',
      'Cloud Security Analyzer',
    ];

    for (const name of expectedNames) {
      expect(screen.getByRole('heading', { level: 2, name })).toBeDefined();
    }

    const cardHeadings = screen.getAllByRole('heading', { level: 2 }).filter((h) => h.textContent !== 'Need a Custom Solution?' && h.textContent !== 'No products found');
    expect(cardHeadings.length).toBe(15);
  });

  it('renders ProductCard with service-card styling, category pill, and "Enquire about this product" CTA', () => {
    const product = publishedProducts[0]!;
    const { container } = render(<ProductCard product={product} />);

    expect(screen.getByRole('heading', { level: 2, name: product.name })).toBeDefined();
    expect(screen.getByText(product.category!)).toBeDefined();
    expect(screen.getByText(product.description)).toBeDefined();

    const cta = screen.getByRole('link', { name: /Enquire about this product/i });
    expect(cta.getAttribute('href')).toBe(`/contact?product=${encodeURIComponent(product.slug)}`);

    // Verify service card visual styling: w-10 h-10 rounded-lg bg-silver-soft container
    const iconContainer = container.querySelector('.w-10.h-10.rounded-lg.bg-silver-soft');
    expect(iconContainer).not.toBeNull();
  });

  it('verifies every product CTA links to /contact?product=<slug> with exact prefill', () => {
    render(<ProductsView products={publishedProducts} />);

    const ctas = screen.getAllByRole('link', { name: /Enquire about this product/i });
    expect(ctas.length).toBe(15);

    for (let i = 0; i < publishedProducts.length; i++) {
      const prod = publishedProducts[i]!;
      expect(ctas[i]?.getAttribute('href')).toBe(`/contact?product=${encodeURIComponent(prod.slug)}`);
    }
  });

  it('filters products via search query matching name, category, and description', () => {
    render(<ProductsView products={publishedProducts} />);

    const searchInput = screen.getByLabelText(/search products/i);

    // Search by name keyword
    fireEvent.change(searchInput, { target: { value: 'phishing' } });
    expect(screen.getByRole('heading', { level: 2, name: 'AI Phishing Detection System' })).toBeDefined();
    expect(screen.queryByRole('heading', { level: 2, name: 'Cloud Security Analyzer' })).toBeNull();

    // Search by category
    fireEvent.change(searchInput, { target: { value: 'Forensics' } });
    expect(screen.getByRole('heading', { level: 2, name: 'Digital Forensics Toolkit' })).toBeDefined();
    expect(screen.queryByRole('heading', { level: 2, name: 'SOC Automation Suite' })).toBeNull();

    // Search by description keyword
    fireEvent.change(searchInput, { target: { value: 'encryption' } });
    expect(screen.getByRole('heading', { level: 2, name: 'Secure File Encryption' })).toBeDefined();
    expect(screen.queryByRole('heading', { level: 2, name: 'Vulnerability Scanner' })).toBeNull();
  });

  it('filters products via filter chips across the 7 category groups', () => {
    render(<ProductsView products={publishedProducts} />);

    // Click "AI Security" chip -> exactly 3 products
    const aiChip = screen.getByRole('button', { name: 'AI Security' });
    fireEvent.click(aiChip);

    expect(screen.getByRole('heading', { level: 2, name: 'AI Malware Detector' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 2, name: 'AI Phishing Detection System' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 2, name: 'AI Chat Security Assistant' })).toBeDefined();
    expect(screen.queryByRole('heading', { level: 2, name: 'Cloud Security Analyzer' })).toBeNull();

    // Click "Cloud Security" chip -> 1 product
    const cloudChip = screen.getByRole('button', { name: 'Cloud Security' });
    fireEvent.click(cloudChip);
    expect(screen.getByRole('heading', { level: 2, name: 'Cloud Security Analyzer' })).toBeDefined();
    expect(screen.queryByRole('heading', { level: 2, name: 'AI Malware Detector' })).toBeNull();

    // Click "All" chip -> restores all 15
    const allChip = screen.getByRole('button', { name: 'All' });
    fireEvent.click(allChip);
    const cardHeadings = screen.getAllByRole('heading', { level: 2 }).filter((h) => h.textContent !== 'Need a Custom Solution?' && h.textContent !== 'No products found');
    expect(cardHeadings.length).toBe(15);
  });

  it('handles search + chip combinations and displays clear filters empty state', () => {
    render(<ProductsView products={publishedProducts} />);

    const searchInput = screen.getByLabelText(/search products/i);
    const aiChip = screen.getByRole('button', { name: 'AI Security' });

    // Chip AI Security + search "phishing" -> 1 match
    fireEvent.click(aiChip);
    fireEvent.change(searchInput, { target: { value: 'phishing' } });
    expect(screen.getByRole('heading', { level: 2, name: 'AI Phishing Detection System' })).toBeDefined();

    // Chip AI Security + search "cloud" -> 0 matches, displays empty state
    fireEvent.change(searchInput, { target: { value: 'cloud' } });
    expect(screen.getByRole('heading', { level: 2, name: 'No products found' })).toBeDefined();

    // Clear filters restores all 15
    const clearBtn = screen.getByRole('button', { name: 'Clear filters' });
    fireEvent.click(clearBtn);
    const cardHeadings = screen.getAllByRole('heading', { level: 2 }).filter((h) => h.textContent !== 'Need a Custom Solution?' && h.textContent !== 'No products found');
    expect(cardHeadings.length).toBe(15);
  });

  it('renders "Need a Custom Solution?" section with CTA to /contact', () => {
    render(<ProductsView products={publishedProducts} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Need a Custom Solution?' })).toBeDefined();
    const customSolutionCta = screen.getByRole('link', { name: 'Contact our team' });
    expect(customSolutionCta.getAttribute('href')).toBe('/contact');
  });

  it('ensures no external links exist on the products page', () => {
    const { container } = render(<ProductsView products={publishedProducts} />);
    const links = Array.from(container.querySelectorAll('a'));

    for (const link of links) {
      const href = link.getAttribute('href') || '';
      expect(href.startsWith('http://') || href.startsWith('https://')).toBe(false);
      expect(href.startsWith('/') || href.startsWith('#')).toBe(true);
    }
  });

  it('generates indexable metadata and includes /products in sitemap when published', async () => {
    const meta = generateProductsMetadata(publishedProducts);
    expect(meta.robots).toEqual({ index: true, follow: true });

    const sitemapItems = await sitemap();
    const urls = sitemapItems.map((i) => i.url);
    const hasProducts = urls.some((u) => u.endsWith('/products'));
    expect(hasProducts).toBe(true);
  });

  it('activates Our Products nav item to link /products in companyMenu', () => {
    const productItem = companyMenu.items.find((i) => i.label === 'Our Products');
    expect(productItem).toBeDefined();
    expect(productItem?.href).toBe('/products');
    expect(productItem?.comingSoon).toBe(false);
  });

  it('renders honest empty state when 0 published products provided', () => {
    render(<ProductsView products={[]} />);

    expect(screen.getByRole('heading', { level: 1, name: 'AI + Cybersecurity Solutions' })).toBeDefined();
    expect(screen.getByText('Product details are being finalized.')).toBeDefined();
    const contactBtn = screen.getByRole('link', { name: 'Contact us' });
    expect(contactBtn.getAttribute('href')).toBe('/contact');

    const metaEmpty = generateProductsMetadata([]);
    expect(metaEmpty.robots).toEqual({ index: false, follow: false });
  });
});
