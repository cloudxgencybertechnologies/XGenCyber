import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import Link from '../../../components/AppLink';
import { Container } from '../../../components/ui/Container';
import { Breadcrumbs } from '../../../components/ui/Breadcrumbs';
import { Button } from '../../../components/ui/Button';
import { SafeMarkdown } from '../../../lib/safeMarkdown';
import { TableOfContents } from '../../../components/blog/TableOfContents';
import { BlogCategoryLabels } from '../../../components/blog/PostCard';
import { getPublicBlogPostBySlug } from '../../../lib/blogApi';
import { safeJsonLd } from '../../../lib/safeJsonLd';
import { siteConfig } from '../../../config/site';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const res = await getPublicBlogPostBySlug(slug);

  if (!res.ok) {
    return { title: 'Post Not Found' };
  }

  const post = res.data;
  const url = `${siteConfig.siteUrl}/blog/${post.slug}`;
  const coverUrl = post.coverImage ? `${url}/cover` : undefined;

  return {
    title: post.title,
    description: post.excerpt,
    alternates: {
      canonical: url,
    },
    openGraph: {
      title: post.title,
      description: post.excerpt,
      url,
      type: 'article',
      publishedTime: new Date(post.publishedAt).toISOString(),
      authors: [post.authorName],
      images: coverUrl ? [{ url: coverUrl, alt: post.coverImage?.alt }] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.excerpt,
      images: coverUrl ? [coverUrl] : undefined,
    },
  };
}

export default async function BlogPostDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const res = await getPublicBlogPostBySlug(slug);

  if (!res.ok) {
    notFound();
  }

  const post = res.data;
  let nonce: string | undefined;
  try {
    nonce = (await headers()).get('x-nonce') ?? undefined;
  } catch {
    // Outside request store in tests
  }

  const formattedDate = new Date(post.publishedAt).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const categoryLabel = BlogCategoryLabels[post.category] || post.category;

  const breadcrumbs = [
    { label: 'Home', href: '/' },
    { label: 'Blog', href: '/blog' },
    { label: post.title, href: `/blog/${post.slug}` },
  ];

  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.excerpt,
    datePublished: new Date(post.publishedAt).toISOString(),
    author: {
      '@type': 'Person',
      name: post.authorName,
    },
    publisher: {
      '@type': 'Organization',
      name: siteConfig.siteName,
      url: siteConfig.siteUrl,
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${siteConfig.siteUrl}/blog/${post.slug}`,
    },
    image: post.coverImage ? `${siteConfig.siteUrl}/blog/${post.slug}/cover` : undefined,
  };

  return (
    <main className="bg-surface min-h-screen py-10 sm:py-16">
      <script type="application/ld+json" nonce={nonce}>
        {safeJsonLd(articleJsonLd)}
      </script>

      <Container className="max-w-4xl">
        <Breadcrumbs items={breadcrumbs} className="mb-8" />

        {/* Article Header */}
        <header className="mb-10 border-b border-border pb-8">
          <div className="flex flex-wrap items-center gap-2.5 text-sm text-ink/70">
            <span className="rounded-full bg-red/10 px-3 py-1 font-medium text-red">
              {categoryLabel}
            </span>
            <span>•</span>
            <time dateTime={new Date(post.publishedAt).toISOString()}>{formattedDate}</time>
            <span>•</span>
            <span>{post.readingMinutes} min read</span>
          </div>

          <h1 className="mt-4 font-serif text-3xl font-bold tracking-tight text-ink sm:text-5xl sm:leading-tight">
            {post.title}
          </h1>

          <p className="mt-4 text-lg leading-relaxed text-ink/80">{post.excerpt}</p>

          <div className="mt-6 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-carbon text-sm font-semibold text-white">
              {post.authorName.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-semibold text-ink">{post.authorName}</p>
              <p className="text-xs text-ink/70">Author</p>
            </div>
          </div>
        </header>

        {/* Cover Image */}
        {post.coverImage ? (
          <figure className="mb-10 overflow-hidden rounded-2xl border border-border bg-silver-soft/20">
            <img
              src={`/api/v1/public/blog/${post.slug}/cover`}
              alt={post.coverImage.alt}
              width={1200}
              height={675}
              decoding="async"
              loading="lazy"
              className="aspect-video w-full object-cover"
            />
            {post.coverImage.alt ? (
              <figcaption className="p-3 text-center text-xs text-ink/60">
                {post.coverImage.alt}
              </figcaption>
            ) : null}
          </figure>
        ) : null}

        {/* Table of Contents */}
        <TableOfContents toc={post.toc} />

        {/* Article Body */}
        <div className="prose max-w-none text-ink">
          <SafeMarkdown content={post.body} />
        </div>

        {/* Tags */}
        {post.tags && post.tags.length > 0 ? (
          <div className="mt-12 flex flex-wrap items-center gap-2 border-t border-border pt-6">
            <span className="text-xs font-semibold uppercase tracking-wider text-ink/60">Tags:</span>
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-border bg-white px-3 py-1 text-xs font-medium text-ink/80"
              >
                #{tag}
              </span>
            ))}
          </div>
        ) : null}

        {/* Bottom CTA and Navigation */}
        <div className="mt-12 flex flex-col gap-6 rounded-2xl border border-border bg-carbon p-8 text-white sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-2xl font-bold">Need assistance with your security posture?</h2>
            <p className="mt-1 max-w-xl text-sm text-silver-soft">
              Speak with our engineering and cybersecurity specialists.
            </p>
          </div>
          <Button href="/contact" variant="primary" size="md" className="shrink-0">
            Contact Us
          </Button>
        </div>

        <div className="mt-8">
          <Link
            href="/blog"
            className="text-sm font-medium text-red hover:underline focus:outline-none focus:ring-2 focus:ring-red rounded"
          >
            &larr; Back to all articles
          </Link>
        </div>
      </Container>
    </main>
  );
}
