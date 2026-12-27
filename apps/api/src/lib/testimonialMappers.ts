import type { Types } from 'mongoose';
import type { TestimonialDocument } from '../models/Testimonial.js';
import type { AdminTestimonial, PublicTestimonial } from '@site/shared';

export function toAdminTestimonial(doc: TestimonialDocument): AdminTestimonial {
  return {
    id: (doc._id as Types.ObjectId).toString(),
    quote: doc.quote,
    authorName: doc.authorName ?? null,
    authorRole: doc.authorRole,
    organization: doc.organization ?? null,
    anonymous: Boolean(doc.anonymous),
    relatedServiceSlug: doc.relatedServiceSlug ?? null,
    permissionConfirmed: Boolean(doc.permissionConfirmed),
    permissionNote: doc.permissionNote ?? null,
    featured: Boolean(doc.featured),
    sortOrder: doc.sortOrder ?? 0,
    status: doc.status,
    publishedAt: doc.publishedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function toPublicTestimonial(doc: TestimonialDocument): PublicTestimonial {
  const isAnonymous = Boolean(doc.anonymous);
  return {
    quote: doc.quote,
    displayName: isAnonymous ? null : (doc.authorName || null),
    authorRole: doc.authorRole,
    organization: doc.organization ?? null,
    relatedServiceSlug: doc.relatedServiceSlug ?? null,
    featured: Boolean(doc.featured),
  };
}
