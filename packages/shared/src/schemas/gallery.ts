import { z } from 'zod';
import {
  GalleryCategories,
  GalleryStatuses,
  AllowedGalleryExtensions,
} from '../constants.js';
import { createPlainTextSchema, ObjectIdSchema } from '../primitives.js';
import { hasBracketPlaceholder } from './blog.js';

export const GalleryCategorySchema = z.enum(GalleryCategories);
export const GalleryStatusSchema = z.enum(GalleryStatuses);
export const AllowedGalleryExtensionSchema = z.enum(AllowedGalleryExtensions);

export const GalleryTitleSchema = createPlainTextSchema({ min: 3, max: 80 }).refine(
  (val) => !hasBracketPlaceholder(val),
  { message: 'Bracket placeholders are forbidden in title' },
);

export const GalleryCaptionSchema = z
  .string()
  .max(200, 'Caption must not exceed 200 characters')
  .trim()
  .refine((val) => !val || !hasBracketPlaceholder(val), {
    message: 'Bracket placeholders are forbidden in caption',
  })
  .optional()
  .nullable();

export const GalleryAltTextSchema = createPlainTextSchema({ min: 10, max: 160 }).refine(
  (val) => !hasBracketPlaceholder(val),
  { message: 'Bracket placeholders are forbidden in altText' },
);

export const GalleryItemDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be an ISO date (YYYY-MM-DD)')
  .optional()
  .nullable();

export const GalleryImageSchema = z.strictObject({
  storedName: z.string().min(1),
  ext: AllowedGalleryExtensionSchema,
  mime: z.string().min(1),
  sizeBytes: z.number().int().min(1).max(2 * 1024 * 1024),
  sha256: z.string().regex(/^[0-9a-f]{64}$/, 'Invalid SHA-256 hash'),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  alt: GalleryAltTextSchema,
});
export type GalleryImage = z.infer<typeof GalleryImageSchema>;

export const CreateGalleryItemSchema = z.strictObject({
  title: GalleryTitleSchema,
  caption: GalleryCaptionSchema,
  altText: z
    .string()
    .max(160, 'Alt text must not exceed 160 characters')
    .trim()
    .refine((val) => !val || !hasBracketPlaceholder(val), {
      message: 'Bracket placeholders are forbidden in altText',
    })
    .optional()
    .nullable(),
  category: GalleryCategorySchema,
  itemDate: GalleryItemDateSchema,
  sortOrder: z.number().int().optional().default(0),
  showsPeople: z.boolean().optional().default(false),
  peoplePermissionConfirmed: z.boolean().optional().default(false),
  peoplePermissionNote: z
    .string()
    .max(300, 'Permission note must not exceed 300 characters')
    .trim()
    .optional()
    .nullable(),
});
export type CreateGalleryItem = z.infer<typeof CreateGalleryItemSchema>;

export const UpdateGalleryItemSchema = z.strictObject({
  title: GalleryTitleSchema.optional(),
  caption: GalleryCaptionSchema,
  altText: z
    .string()
    .max(160, 'Alt text must not exceed 160 characters')
    .trim()
    .refine((val) => !val || !hasBracketPlaceholder(val), {
      message: 'Bracket placeholders are forbidden in altText',
    })
    .optional()
    .nullable(),
  category: GalleryCategorySchema.optional(),
  itemDate: GalleryItemDateSchema,
  sortOrder: z.number().int().optional(),
  showsPeople: z.boolean().optional(),
  peoplePermissionConfirmed: z.boolean().optional(),
  peoplePermissionNote: z
    .string()
    .max(300, 'Permission note must not exceed 300 characters')
    .trim()
    .optional()
    .nullable(),
});
export type UpdateGalleryItem = z.infer<typeof UpdateGalleryItemSchema>;

export const GalleryItemSchema = z.strictObject({
  id: ObjectIdSchema,
  title: GalleryTitleSchema,
  caption: GalleryCaptionSchema,
  altText: z.string().max(160).optional().nullable(),
  category: GalleryCategorySchema,
  itemDate: GalleryItemDateSchema,
  sortOrder: z.number().int(),
  status: GalleryStatusSchema,
  image: GalleryImageSchema.optional().nullable(),
  showsPeople: z.boolean(),
  peoplePermissionConfirmed: z.boolean(),
  peoplePermissionNote: z.string().max(300).optional().nullable(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});
export type GalleryItem = z.infer<typeof GalleryItemSchema>;

export const AdminGalleryItemListResponseSchema = z.strictObject({
  data: z.array(GalleryItemSchema),
  total: z.number().int(),
});
export type AdminGalleryItemListResponse = z.infer<typeof AdminGalleryItemListResponseSchema>;

export const AdminGalleryItemDetailResponseSchema = z.strictObject({
  data: GalleryItemSchema,
});
export type AdminGalleryItemDetailResponse = z.infer<typeof AdminGalleryItemDetailResponseSchema>;

export const PublicGalleryItemSchema = z.strictObject({
  id: ObjectIdSchema,
  title: GalleryTitleSchema,
  caption: GalleryCaptionSchema,
  altText: GalleryAltTextSchema,
  category: GalleryCategorySchema,
  itemDate: GalleryItemDateSchema,
  sortOrder: z.number().int(),
  imageUrl: z.string().min(1),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  aspectRatio: z.number().positive(),
});
export type PublicGalleryItem = z.infer<typeof PublicGalleryItemSchema>;

export const PublicGalleryResponseSchema = z.strictObject({
  data: z.array(PublicGalleryItemSchema),
  pagination: z.strictObject({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
  categories: z.array(GalleryCategorySchema),
});
export type PublicGalleryResponse = z.infer<typeof PublicGalleryResponseSchema>;

export const GalleryQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  category: GalleryCategorySchema.optional(),
});
export type GalleryQuery = z.infer<typeof GalleryQuerySchema>;

export function validateGalleryPublishReadiness(item: {
  title?: string | null;
  caption?: string | null;
  altText?: string | null;
  category?: string | null;
  image?: unknown | null;
  showsPeople?: boolean | null;
  peoplePermissionConfirmed?: boolean | null;
  peoplePermissionNote?: string | null;
}): { ready: boolean; errors: string[] } {
  const errors: string[] = [];

  const title = item.title?.trim() ?? '';
  if (title.length < 3) {
    errors.push('Title must be at least 3 characters.');
  } else if (title.length > 80) {
    errors.push('Title must not exceed 80 characters.');
  }
  if (hasBracketPlaceholder(title)) {
    errors.push('Title must not contain bracket placeholders.');
  }

  const caption = item.caption?.trim() ?? '';
  if (caption.length > 200) {
    errors.push('Caption must not exceed 200 characters.');
  }
  if (caption.length > 0 && hasBracketPlaceholder(caption)) {
    errors.push('Caption must not contain bracket placeholders.');
  }

  const alt = item.altText?.trim() ?? '';
  if (alt.length < 10) {
    errors.push('Alt text must be at least 10 characters.');
  } else if (alt.length > 160) {
    errors.push('Alt text must not exceed 160 characters.');
  }
  if (hasBracketPlaceholder(alt)) {
    errors.push('Alt text must not contain bracket placeholders.');
  }

  if (!item.category || !(GalleryCategories as readonly string[]).includes(item.category)) {
    errors.push('Valid category is required.');
  }

  if (!item.image) {
    errors.push('An uploaded image is required to publish.');
  }

  if (item.showsPeople) {
    if (!item.peoplePermissionConfirmed) {
      errors.push('Written permission confirmation is required for items showing people.');
    }
  }

  return {
    ready: errors.length === 0,
    errors,
  };
}

