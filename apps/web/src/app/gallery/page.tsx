import React from 'react';
import type { Metadata } from 'next';
import { Container } from '../../components/ui/Container';
import { PageHeader } from '../../components/ui/PageHeader';
import { Breadcrumbs } from '../../components/ui/Breadcrumbs';
import { Button } from '../../components/ui/Button';
import { GalleryBrowser } from '../../components/gallery/GalleryBrowser';
import { getPublicGallery } from '../../lib/galleryApi';
import { siteConfig } from '../../config/site';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const res = await getPublicGallery();
  const hasItems = res.ok && res.data.pagination.total > 0;

  return {
    title: 'Gallery',
    description: 'Photographs from our company events, workplace, and cybersecurity workshops.',
    alternates: {
      canonical: `${siteConfig.siteUrl}/gallery`,
    },
    robots: hasItems
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      title: 'Gallery',
      description: 'Photographs from our company events, workplace, and cybersecurity workshops.',
      url: `${siteConfig.siteUrl}/gallery`,
      type: 'website',
    },
  };
}

export default async function GalleryPage() {
  const res = await getPublicGallery();
  const items = res.ok ? res.data.data : [];
  const total = res.ok ? res.data.pagination.total : 0;
  const categories = res.ok ? res.data.categories : [];

  const breadcrumbs = [
    { label: 'Home', href: '/' },
    { label: 'Gallery', href: '/gallery' },
  ];

  return (
    <main className="bg-surface min-h-screen py-10 sm:py-16">
      <Container>
        <Breadcrumbs items={breadcrumbs} className="mb-6" />

        <PageHeader
          title="Gallery"
          description="Photographs from our company events, workplace, and cybersecurity workshops."
          className="mb-10 sm:mb-14"
        />

        {total === 0 ? (
          <div className="rounded-2xl border border-border bg-white p-12 text-center sm:p-16">
            <h2 className="font-serif text-2xl font-bold text-ink">
              No gallery items available yet
            </h2>
            <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-slate">
              Photographs from our team, events, and workshops will appear here as they are published.
            </p>
            <div className="mt-6 flex justify-center">
              <Button href="/contact" variant="primary">
                Get in touch
              </Button>
            </div>
          </div>
        ) : (
          <GalleryBrowser
            initialItems={items}
            availableCategories={categories}
          />
        )}
      </Container>
    </main>
  );
}

