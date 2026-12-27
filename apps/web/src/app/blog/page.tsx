import React from 'react';
import type { Metadata } from 'next';
import { Container } from '../../components/ui/Container';
import { PageHeader } from '../../components/ui/PageHeader';
import { Breadcrumbs } from '../../components/ui/Breadcrumbs';
import { BlogBrowser } from '../../components/blog/BlogBrowser';
import { getPublicBlogPosts } from '../../lib/blogApi';
import { siteConfig } from '../../config/site';
import type { BlogCategory } from '@site/shared';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const res = await getPublicBlogPosts({ page: 1 });
  const hasPosts = res.ok && res.data.total > 0;

  return {
    title: 'Blog',
    description: `Articles, practical guides, and security analysis from ${siteConfig.siteName}.`,
    alternates: {
      canonical: `${siteConfig.siteUrl}/blog`,
    },
    robots: hasPosts
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      title: 'Blog',
      description: `Articles, practical guides, and security analysis from ${siteConfig.siteName}.`,
      url: `${siteConfig.siteUrl}/blog`,
      type: 'website',
    },
  };
}

interface PageProps {
  searchParams: Promise<{ page?: string; category?: string; tag?: string }>;
}

export default async function BlogListPage({ searchParams }: PageProps) {
  const resolvedParams = await searchParams;
  const pageNum = parseInt(resolvedParams.page || '1', 10);
  const page = Number.isInteger(pageNum) && pageNum > 0 ? pageNum : 1;
  const category = resolvedParams.category?.trim();
  const tag = resolvedParams.tag?.trim();

  const [postsRes, allPostsRes] = await Promise.all([
    getPublicBlogPosts({ page, category, tag }),
    getPublicBlogPosts({ page: 1 }),
  ]);

  const posts = postsRes.ok ? postsRes.data.data : [];
  const total = postsRes.ok ? postsRes.data.total : 0;
  const totalPages = postsRes.ok ? postsRes.data.totalPages : 1;
  const totalOverall = allPostsRes.ok ? allPostsRes.data.total : 0;

  // Extract categories that actually have published posts
  const availableCategories: BlogCategory[] = [];
  if (allPostsRes.ok) {
    const seen = new Set<BlogCategory>();
    for (const p of allPostsRes.data.data) {
      if (!seen.has(p.category)) {
        seen.add(p.category);
        availableCategories.push(p.category);
      }
    }
  }

  const breadcrumbs = [
    { label: 'Home', href: '/' },
    { label: 'Blog', href: '/blog' },
  ];

  return (
    <main className="bg-surface min-h-screen py-10 sm:py-16">
      <Container>
        <Breadcrumbs items={breadcrumbs} className="mb-6" />

        <PageHeader
          title="Blog"
          description="Security insights, engineering analysis, and practical guidance from our team."
          className="mb-10 sm:mb-14"
        />

        {totalOverall === 0 ? (
          <div className="rounded-2xl border border-border bg-white p-12 text-center sm:p-16">
            <h2 className="font-serif text-2xl font-bold text-ink">No articles published yet</h2>
            <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-ink/70">
              Our team publishes in-depth security analysis, guides, and updates. Check back soon for newly published articles.
            </p>
          </div>
        ) : (
          <BlogBrowser
            posts={posts}
            total={total}
            currentPage={page}
            totalPages={totalPages}
            activeCategory={category}
            activeTag={tag}
            availableCategories={availableCategories}
          />
        )}
      </Container>
    </main>
  );
}
