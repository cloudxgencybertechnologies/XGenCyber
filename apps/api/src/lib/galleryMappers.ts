import type { Types } from 'mongoose';
import type {
  GalleryItem,
  PublicGalleryItem,
} from '@site/shared';
import type { GalleryItemDocument } from '../models/GalleryItem.js';

export function toAdminGalleryItem(doc: GalleryItemDocument): GalleryItem {
  return {
    id: (doc._id as Types.ObjectId).toString(),
    title: doc.title,
    caption: doc.caption ?? null,
    altText: doc.altText ?? null,
    category: doc.category,
    itemDate: doc.itemDate ?? null,
    sortOrder: doc.sortOrder ?? 0,
    status: doc.status,
    image: doc.image
      ? {
          storedName: doc.image.storedName,
          ext: doc.image.ext,
          mime: doc.image.mime,
          sizeBytes: doc.image.sizeBytes,
          sha256: doc.image.sha256,
          width: doc.image.width,
          height: doc.image.height,
          alt: doc.image.alt,
        }
      : null,
    showsPeople: Boolean(doc.showsPeople),
    peoplePermissionConfirmed: Boolean(doc.peoplePermissionConfirmed),
    peoplePermissionNote: doc.peoplePermissionNote ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function toPublicGalleryItem(doc: GalleryItemDocument): PublicGalleryItem {
  const width = doc.image?.width ?? 1200;
  const height = doc.image?.height ?? 900;
  const aspectRatio = width / height;
  const idStr = (doc._id as Types.ObjectId).toString();

  return {
    id: idStr,
    title: doc.title,
    caption: doc.caption ?? null,
    altText: doc.altText ?? doc.image?.alt ?? doc.title,
    category: doc.category,
    itemDate: doc.itemDate ?? null,
    sortOrder: doc.sortOrder ?? 0,
    imageUrl: `/api/v1/public/gallery/${idStr}/image`,
    width,
    height,
    aspectRatio,
  };
}

