import type { NewsItem, PublicNewsItem } from '@site/shared';
import type { INewsItem } from '../models/NewsItem.js';

function extractId(doc: { _id?: unknown; id?: unknown }): string {
  return String(doc.id || doc._id);
}

export function toAdminNewsItem(doc: INewsItem & { _id?: unknown; id?: unknown }): NewsItem {
  return {
    id: extractId(doc),
    slug: doc.slug,
    title: doc.title,
    summary: doc.summary,
    category: doc.category,
    severity: doc.severity || undefined,
    sourceName: doc.sourceName,
    sourceUrl: doc.sourceUrl,
    itemDate: new Date(doc.itemDate),
    status: doc.status,
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt) : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date(),
  };
}

export function toPublicNewsItem(doc: INewsItem & { _id?: unknown; id?: unknown }): PublicNewsItem {
  return {
    id: extractId(doc),
    slug: doc.slug,
    title: doc.title,
    summary: doc.summary,
    category: doc.category,
    severity: doc.severity || undefined,
    sourceName: doc.sourceName,
    sourceUrl: doc.sourceUrl,
    itemDate: new Date(doc.itemDate),
  };
}
