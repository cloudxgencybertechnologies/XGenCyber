import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  companyMenu,
  resourcesMenu,
  buildCompanyMenu,
  buildResourcesMenu,
  type NavMenuDefinition,
} from '../lib/navMenus';
import { IconKeys } from '@site/shared';

describe('M12-1 ITEM A: Navigation Mega Menus Data Definition', () => {
  const menus: NavMenuDefinition[] = [companyMenu, resourcesMenu];
  const FORBIDDEN_WORDS = ['senior', 'expert', 'certified', 'leading', 'trusted', 'guarantee'];

  it('defines exactly 6 items per menu with exact specified labels', () => {
    expect(companyMenu.items).toHaveLength(6);
    expect(resourcesMenu.items).toHaveLength(6);

    const companyLabels = companyMenu.items.map((i) => i.label);
    expect(companyLabels).toEqual([
      'Our Team',
      'Our Products',
      'Testimonials',
      'Gallery',
      'Career',
      'Internship',
    ]);

    const resourcesLabels = resourcesMenu.items.map((i) => i.label);
    expect(resourcesLabels).toEqual([
      'Blog',
      'Cyber Security Resources',
      'Cyber Security Webinar',
      'Newsroom',
      'Discussion Forums',
      'Downloads',
    ]);
  });

  it('has no duplicate labels within any menu', () => {
    for (const menu of menus) {
      const labels = menu.items.map((i) => i.label);
      const uniqueLabels = new Set(labels);
      expect(uniqueLabels.size).toBe(labels.length);
    }
  });

  it('flags all null-href items as comingSoon and non-null as active', () => {
    for (const menu of menus) {
      for (const item of menu.items) {
        if (item.href === null) {
          expect(item.comingSoon).toBe(true);
        } else {
          expect(item.comingSoon).toBeFalsy();
          expect(typeof item.href).toBe('string');
        }
      }
    }
  });

  it('uses only valid iconKey values from existing IconKeys set', () => {
    const validIcons = new Set(IconKeys);
    for (const menu of menus) {
      for (const item of menu.items) {
        expect(validIcons.has(item.iconKey)).toBe(true);
      }
    }
  });

  it('ensures every non-null href is an existing route or verified anchor in the app tree', () => {
    const appDir = path.resolve(__dirname, '../app');
    const companyPageContent = fs.readFileSync(path.join(appDir, 'company/page.tsx'), 'utf8');

    for (const menu of menus) {
      // Check menu item hrefs
      for (const item of menu.items) {
        if (!item.href) continue;
        const [routePath, anchor] = item.href.split('#');

        if (routePath === '' || routePath === '/') {
          expect(fs.existsSync(path.join(appDir, 'page.tsx'))).toBe(true);
        } else {
          const seg = routePath!.replace(/^\//, '');
          const routeDir = path.join(appDir, seg);
          expect(fs.existsSync(routeDir)).toBe(true);
        }

        if (anchor) {
          expect(routePath).toBe('/company');
          expect(companyPageContent).toContain(`id="${anchor}"`);
        }
      }

      // Check featured CTA href
      const [featPath] = menu.featured.ctaHref.split('#');
      const featSeg = featPath!.replace(/^\//, '');
      expect(fs.existsSync(path.join(appDir, featSeg))).toBe(true);

      // Check footer link href if present
      if (menu.footerLink) {
        const [footerPath] = menu.footerLink.href.split('#');
        const footerSeg = footerPath!.replace(/^\//, '');
        expect(fs.existsSync(path.join(appDir, footerSeg))).toBe(true);
      }
    }
  });

  it('contains no bracket placeholders anywhere in text fields', () => {
    for (const menu of menus) {
      const texts = [
        menu.label,
        menu.featured.title,
        menu.featured.text,
        menu.featured.ctaText,
        menu.footerLink?.text ?? '',
        ...menu.items.map((i) => `${i.label} ${i.description}`),
      ];

      for (const text of texts) {
        expect(text).not.toMatch(/\[.*?\]/);
      }
    }
  });

  it('contains none of the forbidden words in any text', () => {
    for (const menu of menus) {
      const texts = [
        menu.label,
        menu.featured.title,
        menu.featured.text,
        menu.featured.ctaText,
        menu.footerLink?.text ?? '',
        ...menu.items.map((i) => `${i.label} ${i.description}`),
      ];

      for (const text of texts) {
        const lower = text.toLowerCase();
        for (const word of FORBIDDEN_WORDS) {
          expect(lower).not.toContain(word);
        }
      }
    }
  });

  it('defines the exact Internship description as "For students and early-career engineers."', () => {
    const internship = companyMenu.items.find((i) => i.label === 'Internship');
    expect(internship?.description).toBe('For students and early-career engineers.');
  });

  it('wires Downloads in resourcesMenu dynamically: active when available > 0, coming-soon with href null when 0', () => {
    // Current state: 3 published downloads exist, so default resourcesMenu is active
    const dl = resourcesMenu.items.find((i) => i.label === 'Downloads');
    expect(dl?.href).toBe('/downloads');
    expect(dl?.comingSoon).toBe(false);

    // When zero available downloads exist (empty state), Downloads is coming soon with href null
    const shippedMenu = buildResourcesMenu([]);
    const shippedDl = shippedMenu.items.find((i) => i.label === 'Downloads');
    expect(shippedDl?.href).toBeNull();
    expect(shippedDl?.comingSoon).toBe(true);
  });

  it('buildResourcesMenu activates Downloads when available downloads exist', () => {
    const dummyItem = {
      slug: 'test-doc',
      title: 'Test Doc',
      description: 'Desc',
      category: 'guide' as const,
      icon: 'document' as const,
      file: 'doc.pdf',
      fileType: 'PDF' as const,
      sizeBytes: 1024,
      formattedSize: '1 KB',
      available: true,
    };

    const activeMenu = buildResourcesMenu([dummyItem]);
    const activeDl = activeMenu.items.find((i) => i.label === 'Downloads');
    expect(activeDl?.href).toBe('/downloads');
    expect(activeDl?.comingSoon).toBe(false);
  });

  it('wires Our Products dynamically: coming soon in shipped state, active link when published > 0', () => {
    // 1. Shipped state (zero published products)
    const shippedCompany = buildCompanyMenu([]);
    const shippedProductItem = shippedCompany.items.find((i) => i.label === 'Our Products');
    expect(shippedProductItem).toBeDefined();
    expect(shippedProductItem?.href).toBeNull();
    expect(shippedProductItem?.comingSoon).toBe(true);

    // 2. Default export companyMenu has active /products link now that portfolio products are published
    const defaultProductItem = companyMenu.items.find((i) => i.label === 'Our Products');
    expect(defaultProductItem?.href).toBe('/products');
    expect(defaultProductItem?.comingSoon).toBe(false);

    // 3. Populated state with at least 1 confirmed published product
    const populatedCompany = buildCompanyMenu([
      {
        slug: 'test-product',
        name: 'Test Product',
        description: 'Test description',
        status: 'available',
        cta: 'contact',
        icon: 'radar',
      },
    ]);
    const populatedProductItem = populatedCompany.items.find((i) => i.label === 'Our Products');
    expect(populatedProductItem).toBeDefined();
    expect(populatedProductItem?.href).toBe('/products');
    expect(populatedProductItem?.comingSoon).toBe(false);
  });

  it('buildResourcesMenu wires Blog dynamically: coming soon when published count is 0, active link when > 0', () => {
    // Zero published posts: Blog is coming soon with href null
    const zeroBlogMenu = buildResourcesMenu([], 0);
    const zeroBlogItem = zeroBlogMenu.items.find((i) => i.label === 'Blog');
    expect(zeroBlogItem).toBeDefined();
    expect(zeroBlogItem?.href).toBeNull();
    expect(zeroBlogItem?.comingSoon).toBe(true);

    // Default resourcesMenu has 0 published posts by default
    const defaultBlogItem = resourcesMenu.items.find((i) => i.label === 'Blog');
    expect(defaultBlogItem?.href).toBeNull();
    expect(defaultBlogItem?.comingSoon).toBe(true);

    // With 1 or more published posts: Blog links to /blog
    const populatedBlogMenu = buildResourcesMenu([], 1);
    const populatedBlogItem = populatedBlogMenu.items.find((i) => i.label === 'Blog');
    expect(populatedBlogItem).toBeDefined();
    expect(populatedBlogItem?.href).toBe('/blog');
    expect(populatedBlogItem?.comingSoon).toBe(false);
  });

  it('buildResourcesMenu wires Newsroom dynamically: coming soon when published count is 0, active link when > 0', () => {
    // Zero published items: Newsroom is coming soon with href null
    const zeroNewsMenu = buildResourcesMenu([], 0, 0);
    const zeroNewsItem = zeroNewsMenu.items.find((i) => i.label === 'Newsroom');
    expect(zeroNewsItem).toBeDefined();
    expect(zeroNewsItem?.href).toBeNull();
    expect(zeroNewsItem?.comingSoon).toBe(true);

    // Default resourcesMenu has 0 published items by default
    const defaultNewsItem = resourcesMenu.items.find((i) => i.label === 'Newsroom');
    expect(defaultNewsItem?.href).toBeNull();
    expect(defaultNewsItem?.comingSoon).toBe(true);

    // With 1 or more published items: Newsroom links to /newsroom
    const populatedNewsMenu = buildResourcesMenu([], 0, 1);
    const populatedNewsItem = populatedNewsMenu.items.find((i) => i.label === 'Newsroom');
    expect(populatedNewsItem).toBeDefined();
    expect(populatedNewsItem?.href).toBe('/newsroom');
    expect(populatedNewsItem?.comingSoon).toBe(false);
  });

  it('buildCompanyMenu wires Testimonials dynamically: coming soon when count is 0, active link when > 0', () => {
    const zeroMenu = buildCompanyMenu([], 0);
    const zeroItem = zeroMenu.items.find((i) => i.label === 'Testimonials');
    expect(zeroItem?.href).toBeNull();
    expect(zeroItem?.comingSoon).toBe(true);

    const populatedMenu = buildCompanyMenu([], 1);
    const populatedItem = populatedMenu.items.find((i) => i.label === 'Testimonials');
    expect(populatedItem?.href).toBe('/testimonials');
    expect(populatedItem?.comingSoon).toBe(false);
  });

  it('buildCompanyMenu wires Gallery dynamically: coming soon when count is 0, active link when > 0', () => {
    const zeroMenu = buildCompanyMenu([], 0, 0);
    const zeroItem = zeroMenu.items.find((i) => i.label === 'Gallery');
    expect(zeroItem?.href).toBeNull();
    expect(zeroItem?.comingSoon).toBe(true);

    const populatedMenu = buildCompanyMenu([], 0, 1);
    const populatedItem = populatedMenu.items.find((i) => i.label === 'Gallery');
    expect(populatedItem?.href).toBe('/gallery');
    expect(populatedItem?.comingSoon).toBe(false);
  });
});
