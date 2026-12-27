import React from 'react';
import Link from '../AppLink';
import type { PublicPostCard, BlogCategory } from '@site/shared';

export const BlogCategoryLabels: Record<BlogCategory, string> = {
  'security-insights': 'Security Insights',
  'ai': 'AI',
  'company-news': 'Company News',
  'guides': 'Guides',
};

export interface PostCardProps {
  post: PublicPostCard;
}

export function PostCard({ post }: PostCardProps): React.JSX.Element {
  const formattedDate = new Date(post.publishedAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const categoryLabel = BlogCategoryLabels[post.category] || post.category;

  return (
    <article className="group flex flex-col justify-between rounded-xl border border-border bg-surface p-6 shadow-sm transition hover:border-red hover:shadow-md">
      <div>
        {post.coverImage ? (
          <div className="mb-5 overflow-hidden rounded-lg border border-border bg-silver-soft/20">
            <img
              src={`/api/v1/public/blog/${post.slug}/cover`}
              alt={post.coverImage.alt}
              width={640}
              height={360}
              decoding="async"
              loading="lazy"
              className="aspect-video w-full object-cover transition duration-300 group-hover:scale-105"
            />
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 text-xs text-ink/70">
          <span className="rounded-full bg-red/10 px-2.5 py-0.5 font-medium text-red">
            {categoryLabel}
          </span>
          <span>•</span>
          <time dateTime={new Date(post.publishedAt).toISOString()}>{formattedDate}</time>
          <span>•</span>
          <span>{post.readingMinutes} min read</span>
        </div>

        <h3 className="mt-3 font-serif text-xl font-bold tracking-tight text-ink group-hover:text-red">
          <Link
            href={`/blog/${post.slug}`}
            className="focus:outline-none focus:ring-2 focus:ring-red rounded"
          >
            {post.title}
          </Link>
        </h3>

        <p className="mt-2 text-sm leading-relaxed text-ink/80 line-clamp-3">
          {post.excerpt}
        </p>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-xs text-ink/70">
        <span className="font-medium text-ink">{post.authorName}</span>
        {post.tags && post.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {post.tags.map((tag) => (
              <span key={tag} className="rounded border border-border bg-white px-1.5 py-0.5 text-slate">
                #{tag}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}
