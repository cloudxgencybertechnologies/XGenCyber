import type { IconKey } from '@site/shared';
import { getAvailableDownloads } from './downloads';
import { getPublishedProducts, type Product } from './products';

export interface NavMenuItem {
  label: string;
  description: string;
  href: string | null;
  iconKey: IconKey;
  comingSoon?: boolean;
}

export interface NavMenuFeatured {
  title: string;
  text: string;
  ctaText: string;
  ctaHref: string;
}

export interface NavMenuFooterLink {
  text: string;
  href: string;
}

export interface NavMenuDefinition {
  key: 'company' | 'resources';
  triggerId: string;
  panelId: string;
  label: string;
  items: NavMenuItem[];
  featured: NavMenuFeatured;
  footerLink?: NavMenuFooterLink;
}

export function buildCompanyMenu(
  publishedProducts: Product[] = getPublishedProducts(),
  testimonialsCount = 0,
  galleryCount = 0,
): NavMenuDefinition {
  const hasProducts = publishedProducts.length > 0;
  const hasTestimonials = testimonialsCount > 0;
  const hasGallery = galleryCount > 0;

  return {
    key: 'company',
    triggerId: 'company-menu-button',
    panelId: 'company-mega-menu',
    label: 'Company',
    items: [
      {
        label: 'Our Team',
        description: 'Meet the people who do the work.',
        href: '/company#team',
        iconKey: 'users',
      },
      hasProducts
        ? {
            label: 'Our Products',
            description: 'Products we build.',
            href: '/products',
            iconKey: 'wrench',
            comingSoon: false,
          }
        : {
            label: 'Our Products',
            description: 'Products we build.',
            href: null,
            iconKey: 'wrench',
            comingSoon: true,
          },
      hasTestimonials
        ? {
            label: 'Testimonials',
            description: 'What clients say about working with us.',
            href: '/testimonials',
            iconKey: 'sparkles',
            comingSoon: false,
          }
        : {
            label: 'Testimonials',
            description: 'What clients say about working with us.',
            href: null,
            iconKey: 'sparkles',
            comingSoon: true,
          },
      hasGallery
        ? {
            label: 'Gallery',
            description: 'Photos from our work and events.',
            href: '/gallery',
            iconKey: 'layout-template',
            comingSoon: false,
          }
        : {
            label: 'Gallery',
            description: 'Photos from our work and events.',
            href: null,
            iconKey: 'layout-template',
            comingSoon: true,
          },
      {
        label: 'Career',
        description: 'Open roles and how to apply.',
        href: '/company#careers',
        iconKey: 'scan-search',
      },
      {
        label: 'Internship',
        description: 'For students and early-career engineers.',
        href: '/company#careers',
        iconKey: 'graduation-cap',
      },
    ],
    featured: {
      title: 'Work with us',
      text: 'Tell us what you need and we will reply by email.',
      ctaText: 'Get in touch',
      ctaHref: '/contact',
    },
    footerLink: { text: 'About the company →', href: '/company' },
  };
}

export const companyMenu: NavMenuDefinition = buildCompanyMenu();

export function buildResourcesMenu(
  availableDownloads: Array<{ slug: string }> = getAvailableDownloads(),
  publishedBlogCount = 0,
  publishedNewsCount = 0,
): NavMenuDefinition {
  const hasDownloads = availableDownloads.length > 0;
  const hasBlog = publishedBlogCount > 0;
  const hasNewsroom = publishedNewsCount > 0;

  return {
    key: 'resources',
    triggerId: 'resources-menu-button',
    panelId: 'resources-mega-menu',
    label: 'Resources',
    items: [
      hasBlog
        ? {
            label: 'Blog',
            description: 'Articles on security and AI.',
            href: '/blog',
            iconKey: 'file-text',
            comingSoon: false,
          }
        : {
            label: 'Blog',
            description: 'Articles on security and AI.',
            href: null,
            iconKey: 'file-text',
            comingSoon: true,
          },
      { label: 'Cyber Security Resources', description: 'Guides and reference material.', href: '/resources', iconKey: 'shield-check' },
      { label: 'Cyber Security Webinar', description: 'Sessions on practical security topics.', href: null, iconKey: 'presentation', comingSoon: true },
      hasNewsroom
        ? {
            label: 'Newsroom',
            description: 'Curated cybersecurity news feed.',
            href: '/newsroom',
            iconKey: 'megaphone',
            comingSoon: false,
          }
        : {
            label: 'Newsroom',
            description: 'Curated cybersecurity news feed.',
            href: null,
            iconKey: 'megaphone',
            comingSoon: true,
          },
      { label: 'Discussion Forums', description: 'Join the conversation.', href: null, iconKey: 'network', comingSoon: true },
      hasDownloads
        ? {
            label: 'Downloads',
            description: 'Checklists and documents to download.',
            href: '/downloads',
            iconKey: 'cloud',
            comingSoon: false,
          }
        : {
            label: 'Downloads',
            description: 'Checklists and documents to download.',
            href: null,
            iconKey: 'cloud',
            comingSoon: true,
          },
    ],
    featured: {
      title: 'Resources',
      text: 'Guides and documents will appear here as they are published.',
      ctaText: 'Resources overview →',
      ctaHref: '/resources',
    },
  };
}

export const resourcesMenu: NavMenuDefinition = buildResourcesMenu();
