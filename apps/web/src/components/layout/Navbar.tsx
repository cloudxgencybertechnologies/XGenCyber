import React from 'react';
import Link from '../AppLink';
import { Container } from '../ui/Container';
import { Logo } from '../ui/Logo';
import { Button } from '../ui/Button';
import { DesktopNav } from './DesktopNav';
import { MobileMenu } from './MobileMenu';
import {
  getPublicServicesWithFallback,
  getPublicGroupsWithFallback,
} from '../../lib/api';
import { getPublicDownloads } from '../../lib/downloadsApi';
import { getPublicBlogPosts } from '../../lib/blogApi';
import { getPublicNewsroom } from '../../lib/newsroomApi';
import { getPublicTestimonials } from '../../lib/testimonialsApi';
import { getPublicGallery } from '../../lib/galleryApi';
import { buildNavModel } from '../../lib/navModel';
import { buildCompanyMenu, buildResourcesMenu } from '../../lib/navMenus';
import { siteConfig } from '../../config/site';

export async function Navbar() {
  const [services, groups, downloadsRes, blogRes, newsroomRes, testimonialsRes, galleryRes] = await Promise.all([
    getPublicServicesWithFallback(),
    getPublicGroupsWithFallback(),
    getPublicDownloads(),
    getPublicBlogPosts({ page: 1 }),
    getPublicNewsroom({ page: 1 }),
    getPublicTestimonials(),
    getPublicGallery({ page: 1 }),
  ]);

  const model = buildNavModel({ services, groups });
  const publishedTestimonialsCount = testimonialsRes.ok ? testimonialsRes.data.total : 0;
  const publishedGalleryCount = galleryRes.ok ? galleryRes.data.pagination.total : 0;
  const companyMenu = buildCompanyMenu(undefined, publishedTestimonialsCount, publishedGalleryCount);
  const availableDownloads = downloadsRes.ok ? downloadsRes.data : [];
  const publishedBlogCount = blogRes.ok ? blogRes.data.total : 0;
  const publishedNewsCount = newsroomRes.ok ? newsroomRes.data.total : 0;
  const resourcesMenu = buildResourcesMenu(
    availableDownloads,
    publishedBlogCount,
    publishedNewsCount,
  );
  

  return (
    <header className="sticky top-0 z-40 w-full border-b border-line-dark bg-carbon/95 backdrop-blur-md">
      <Container className="flex items-center justify-between h-16 sm:h-20">
        {/* Brand */}
        <Link
          href="/"
          className="inline-flex items-center text-white focus:outline-none focus:ring-2 focus:ring-silver focus:ring-offset-2 focus:ring-offset-carbon rounded"
          aria-label={siteConfig.siteName}
        >
          <Logo height={32} />
        </Link>

        {/* Desktop Navigation (>= lg only) */}
        <div className="hidden lg:flex items-center gap-6">
          <DesktopNav model={model} companyMenu={companyMenu} resourcesMenu={resourcesMenu} />
          <Button href="/contact" variant="primary" size="sm">
            Get in Touch
          </Button>
        </div>

        {/* Mobile Navigation (< lg only) */}
        <div className="lg:hidden">
          <MobileMenu model={model} services={services} companyMenu={companyMenu} resourcesMenu={resourcesMenu} />
        </div>
      </Container>
    </header>
  );
}
