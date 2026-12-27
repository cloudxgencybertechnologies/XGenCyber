import type { MetadataRoute } from 'next';
import { siteConfig } from '../config/site';
import { getPublicServicesWithFallback } from '../lib/api';
import { getPublicDownloads } from '../lib/downloadsApi';
import { getPublishedProducts } from '../lib/products';
import { getPublicBlogPosts } from '../lib/blogApi';
import { getPublicNewsroom } from '../lib/newsroomApi';
import { getPublicTestimonials } from '../lib/testimonialsApi';
import { getPublicGallery } from '../lib/galleryApi';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [services, downloadsRes, publishedProducts, blogRes, newsroomRes, testimonialsRes, galleryRes] = await Promise.all([
    getPublicServicesWithFallback(),
    getPublicDownloads(),
    Promise.resolve(getPublishedProducts()),
    getPublicBlogPosts({ page: 1 }),
    getPublicNewsroom({ page: 1 }),
    getPublicTestimonials(),
    getPublicGallery({ page: 1 }),
  ]);

  const availableDownloads = downloadsRes.ok ? downloadsRes.data : [];

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteConfig.siteUrl}`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${siteConfig.siteUrl}/services`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${siteConfig.siteUrl}/company`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${siteConfig.siteUrl}/contact`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
  ];

  if (publishedProducts.length > 0) {
    staticRoutes.push({
      url: `${siteConfig.siteUrl}/products`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  if (availableDownloads.length > 0) {
    staticRoutes.push({
      url: `${siteConfig.siteUrl}/downloads`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  if (blogRes.ok && blogRes.data.total > 0) {
    staticRoutes.push({
      url: `${siteConfig.siteUrl}/blog`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    });
  }

  if (newsroomRes.ok && newsroomRes.data.total > 0) {
    staticRoutes.push({
      url: `${siteConfig.siteUrl}/newsroom`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    });
  }

  if (testimonialsRes.ok && testimonialsRes.data.total > 0) {
    staticRoutes.push({
      url: `${siteConfig.siteUrl}/testimonials`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  if (galleryRes.ok && galleryRes.data.pagination.total > 0) {
    staticRoutes.push({
      url: `${siteConfig.siteUrl}/gallery`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  // Only include service detail routes when backed by real API data (never fake/fallback services)
  const isFallback = Boolean(services.isFallback);
  const serviceRoutes: MetadataRoute.Sitemap = isFallback
    ? []
    : services.map((service) => ({
        url: `${siteConfig.siteUrl}/services/${service.slug}`,
        lastModified: new Date(),
        changeFrequency: 'weekly',
        priority: 0.8,
      }));

  const blogRoutes: MetadataRoute.Sitemap = (blogRes.ok ? blogRes.data.data : []).map((post) => ({
    url: `${siteConfig.siteUrl}/blog/${post.slug}`,
    lastModified: new Date(post.publishedAt),
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  return [...staticRoutes, ...serviceRoutes, ...blogRoutes];
}
