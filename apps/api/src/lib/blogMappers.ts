import { parseMarkdown, type Post, type PublicPostCard, type PublicPostDetail } from '@site/shared';
import type { IPost } from '../models/Post.js';

function extractId(doc: { _id?: unknown; id?: unknown }): string {
  return String(doc.id || doc._id);
}

export function toAdminPost(doc: IPost & { _id?: unknown; id?: unknown }): Post {
  return {
    id: extractId(doc),
    slug: doc.slug,
    title: doc.title,
    excerpt: doc.excerpt,
    body: doc.body,
    category: doc.category,
    tags: doc.tags || [],
    authorName: doc.authorName,
    coverImage: doc.coverImage
      ? {
          storedName: doc.coverImage.storedName,
          ext: doc.coverImage.ext,
          mime: doc.coverImage.mime,
          sizeBytes: doc.coverImage.sizeBytes,
          sha256: doc.coverImage.sha256,
          alt: doc.coverImage.alt,
        }
      : undefined,
    status: doc.status,
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt) : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date(),
  };
}

export function toPublicPostCard(doc: IPost & { _id?: unknown; id?: unknown }): PublicPostCard {
  const parsed = parseMarkdown(doc.body);
  return {
    id: extractId(doc),
    slug: doc.slug,
    title: doc.title,
    excerpt: doc.excerpt,
    category: doc.category,
    tags: doc.tags || [],
    authorName: doc.authorName,
    coverImage: doc.coverImage ? { alt: doc.coverImage.alt } : undefined,
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt) : new Date(),
    readingMinutes: parsed.readingMinutes,
    createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date(),
  };
}

export function toPublicPostDetail(doc: IPost & { _id?: unknown; id?: unknown }): PublicPostDetail {
  const parsed = parseMarkdown(doc.body);
  return {
    id: extractId(doc),
    slug: doc.slug,
    title: doc.title,
    excerpt: doc.excerpt,
    body: doc.body,
    category: doc.category,
    tags: doc.tags || [],
    authorName: doc.authorName,
    coverImage: doc.coverImage ? { alt: doc.coverImage.alt } : undefined,
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt) : new Date(),
    readingMinutes: parsed.readingMinutes,
    toc: parsed.toc,
    createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date(),
  };
}
