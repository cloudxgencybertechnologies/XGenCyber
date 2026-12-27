import { z } from 'zod';
import {
  DownloadCategories,
  DownloadStatuses,
  AllowedDownloadExtensions,
} from '../constants.js';
import { createPlainTextSchema, ObjectIdSchema, SlugSchema } from '../primitives.js';

export const DownloadCategorySchema = z.enum(DownloadCategories);
export const DownloadStatusSchema = z.enum(DownloadStatuses);
export const AllowedDownloadExtensionSchema = z.enum(AllowedDownloadExtensions);

export const DownloadTitleSchema = createPlainTextSchema({ min: 1, max: 120 }).refine(
  (val) => !/\[.*?\]/.test(val),
  { message: 'Bracket placeholders are forbidden in title' },
);

export const DownloadDescriptionSchema = createPlainTextSchema({ min: 1, max: 300 }).refine(
  (val) => !/\[.*?\]/.test(val),
  { message: 'Bracket placeholders are forbidden in description' },
);

export const DownloadFileSchema = z.strictObject({
  storedName: z.string().min(1),
  originalName: z.string().min(1).max(255),
  ext: AllowedDownloadExtensionSchema,
  mime: z.string().min(1),
  sizeBytes: z.number().int().min(1).max(10 * 1024 * 1024),
  sha256: z.string().regex(/^[0-9a-f]{64}$/, 'Invalid SHA-256 hash'),
});
export type DownloadFile = z.infer<typeof DownloadFileSchema>;

export const DownloadSchema = z.strictObject({
  id: ObjectIdSchema,
  slug: SlugSchema,
  title: DownloadTitleSchema,
  description: DownloadDescriptionSchema,
  category: DownloadCategorySchema,
  status: DownloadStatusSchema,
  file: DownloadFileSchema.optional(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});
export type Download = z.infer<typeof DownloadSchema>;

export const CreateDownloadSchema = z.strictObject({
  title: DownloadTitleSchema,
  slug: SlugSchema.optional(),
  description: DownloadDescriptionSchema,
  category: DownloadCategorySchema,
});
export type CreateDownload = z.infer<typeof CreateDownloadSchema>;

export const UpdateDownloadSchema = z.strictObject({
  title: DownloadTitleSchema.optional(),
  slug: SlugSchema.optional(),
  description: DownloadDescriptionSchema.optional(),
  category: DownloadCategorySchema.optional(),
});
export type UpdateDownload = z.infer<typeof UpdateDownloadSchema>;

export const PublicDownloadItemSchema = z.strictObject({
  id: ObjectIdSchema,
  slug: SlugSchema,
  title: z.string().min(1).max(120),
  description: z.string().min(1).max(300),
  category: DownloadCategorySchema,
  fileType: z.string().min(1),
  sizeBytes: z.number().int().min(1),
  formattedSize: z.string().min(1),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});
export type PublicDownloadItem = z.infer<typeof PublicDownloadItemSchema>;

export const AdminDownloadListResponseSchema = z.strictObject({
  data: z.array(DownloadSchema),
  total: z.number().int().nonnegative(),
});
export type AdminDownloadListResponse = z.infer<typeof AdminDownloadListResponseSchema>;

export const AdminDownloadDetailResponseSchema = z.strictObject({
  data: DownloadSchema,
});
export type AdminDownloadDetailResponse = z.infer<typeof AdminDownloadDetailResponseSchema>;

export const PublicDownloadListResponseSchema = z.strictObject({
  data: z.array(PublicDownloadItemSchema),
});
export type PublicDownloadListResponse = z.infer<typeof PublicDownloadListResponseSchema>;

