import React from 'react';
import type { Metadata } from 'next';
import { Container } from '../../components/ui/Container';
import { PageHeader } from '../../components/ui/PageHeader';
import { Breadcrumbs } from '../../components/ui/Breadcrumbs';
import { NewsroomBrowser } from '../../components/newsroom/NewsroomBrowser';
import { getPublicNewsroom } from '../../lib/newsroomApi';
import { siteConfig } from '../../config/site';
import type { NewsCategory } from '@site/shared';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const res = await getPublicNewsroom({ page: 1 });
  const hasItems = res.ok && res.data.total > 0;

  return {
    title: 'Newsroom',
    description: 'Curated cybersecurity intelligence, vulnerability advisories, and industry updates.',
    alternates: {
      canonical: `${siteConfig.siteUrl}/newsroom`,
    },
    robots: hasItems
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      title: 'Newsroom',
      description: 'Curated cybersecurity intelligence, vulnerability advisories, and industry updates.',
      url: `${siteConfig.siteUrl}/newsroom`,
      type: 'website',
    },
  };
}

interface PageProps {
  searchParams: Promise<{ page?: string; category?: string }>;
}

export default async function NewsroomPage({ searchParams }: PageProps) {
  const resolvedParams = await searchParams;
  const pageNum = parseInt(resolvedParams.page || '1', 10);
  const page = Number.isInteger(pageNum) && pageNum > 0 ? pageNum : 1;
  const category = resolvedParams.category?.trim();

  const [newsRes, allNewsRes] = await Promise.all([
    getPublicNewsroom({ page, category }),
    getPublicNewsroom({ page: 1 }),
  ]);

  const items = newsRes.ok ? newsRes.data.data : [];
  const total = newsRes.ok ? newsRes.data.total : 0;
  const totalPages = newsRes.ok ? newsRes.data.totalPages : 1;
  const totalOverall = allNewsRes.ok ? allNewsRes.data.total : 0;
  const availableCategories: NewsCategory[] = allNewsRes.ok
    ? allNewsRes.data.availableCategories || []
    : [];

  const breadcrumbs = [
    { label: 'Home', href: '/' },
    { label: 'Newsroom', href: '/newsroom' },
  ];

  return (
    <main className="bg-surface min-h-screen py-10 sm:py-16">
      <Container>
        <Breadcrumbs items={breadcrumbs} className="mb-6" />

        <PageHeader
          title="Newsroom"
          description="Curated cybersecurity intelligence, vulnerability advisories, and industry updates."
          className="mb-10 sm:mb-14"
        />

        {totalOverall === 0 ? (
          <div className="rounded-2xl border border-border bg-white p-12 text-center sm:p-16">
            <h2 className="font-serif text-2xl font-bold text-ink">
              No news updates published yet
            </h2>
            <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-slate">
              Curated news updates will appear here once published.
            </p>
          </div>
        ) : (
          <NewsroomBrowser
            items={items}
            total={total}
            currentPage={page}
            totalPages={totalPages}
            activeCategory={category}
            availableCategories={availableCategories}
          />
        )}
      </Container>
    </main>
  );
}
