import { z } from 'zod';
import {
  NewsCategories,
  NewsSeverities,
  NewsStatuses,
} from '../constants.js';
import { createPlainTextSchema, ObjectIdSchema, SlugSchema } from '../primitives.js';
import { hasBracketPlaceholder } from './blog.js';

export function validateSourceUrl(rawUrl: string): { valid: boolean; url?: string; error?: string } {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, error: 'Source URL is required.' };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > 500) {
    return { valid: false, error: 'Source URL must not exceed 500 characters.' };
  }

  // Reject internal whitespace, tabs, newlines, and ASCII control characters
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x20\x7f-\x9f\s]/.test(rawUrl)) {
    return { valid: false, error: 'Source URL contains invalid whitespace or control characters.' };
  }

  // Check decoded string to catch obfuscated/percent-encoded schemes
  let decoded = rawUrl;
  try {
    decoded = decodeURIComponent(rawUrl);
  } catch {
    // If malformed percent-encoding, keep rawUrl
  }
  const decodedLower = decoded.toLowerCase();
  if (
    decodedLower.startsWith('javascript:') ||
    decodedLower.startsWith('data:') ||
    decodedLower.startsWith('vbscript:') ||
    decodedLower.startsWith('http:') ||
    decodedLower.startsWith('file:') ||
    decodedLower.startsWith('ftp:')
  ) {
    return { valid: false, error: 'Source URL must use the https:// protocol.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, error: 'Source URL must use the https:// protocol.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Source URL must not contain embedded user credentials.' };
  }

  if (!parsed.hostname || parsed.hostname.length === 0) {
    return { valid: false, error: 'Invalid hostname in Source URL.' };
  }

  return { valid: true, url: parsed.href };
}

export function generateNewsSlug(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80) || 'news-item';
  const suffix = Math.random().toString(36).substring(2, 8);
  return `${base}-${suffix}`;
}

export const SourceUrlSchema = z
  .string()
  .min(1, 'Source URL is required')
  .max(500, 'Source URL must not exceed 500 characters')
  .refine((val) => validateSourceUrl(val).valid, {
    message: 'Source URL must be a valid https:// URL without credentials',
  });

export const NewsSlugSchema = SlugSchema.refine((v) => v.length <= 120, {
  message: 'Slug must be at most 120 characters',
});

export const NewsTitleSchema = createPlainTextSchema({ min: 1, max: 140 }).refine(
  (val) => !hasBracketPlaceholder(val),
  { message: 'Bracket placeholders are forbidden in title' },
);

export const NewsSummarySchema = createPlainTextSchema({ min: 1, max: 300 }).refine(
  (val) => !hasBracketPlaceholder(val),
  { message: 'Bracket placeholders are forbidden in summary' },
);

export const NewsSourceNameSchema = createPlainTextSchema({ min: 1, max: 80 }).refine(
  (val) => !hasBracketPlaceholder(val),
  { message: 'Bracket placeholders are forbidden in source name' },
);

export const NewsCategorySchema = z.enum(NewsCategories);
export const NewsSeveritySchema = z.enum(NewsSeverities);
export const NewsStatusSchema = z.enum(NewsStatuses);

export const NewsItemDateSchema = z.coerce.date().refine(
  (d) => !isNaN(d.getTime()) && d.getTime() <= Date.now() + 60000,
  { message: 'Item date cannot be in the future' },
);

export const NewsItemSchema = z.strictObject({
  id: ObjectIdSchema,
  slug: NewsSlugSchema,
  title: NewsTitleSchema,
  summary: NewsSummarySchema,
  category: NewsCategorySchema,
  severity: NewsSeveritySchema.nullable().optional(),
  sourceName: NewsSourceNameSchema,
  sourceUrl: SourceUrlSchema,
  itemDate: z.coerce.date(),
  status: NewsStatusSchema,
  publishedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type NewsItem = z.infer<typeof NewsItemSchema>;

export const CreateNewsItemSchema = z.strictObject({
  title: NewsTitleSchema,
  summary: NewsSummarySchema,
  category: NewsCategorySchema,
  severity: NewsSeveritySchema.nullable().optional(),
  sourceName: NewsSourceNameSchema,
  sourceUrl: SourceUrlSchema,
  itemDate: NewsItemDateSchema.optional().default(() => new Date()),
  status: NewsStatusSchema.optional().default('draft'),
});
export type CreateNewsItemInput = z.infer<typeof CreateNewsItemSchema>;

export const UpdateNewsItemSchema = z.strictObject({
  title: NewsTitleSchema.optional(),
  summary: NewsSummarySchema.optional(),
  category: NewsCategorySchema.optional(),
  severity: NewsSeveritySchema.nullable().optional(),
  sourceName: NewsSourceNameSchema.optional(),
  sourceUrl: SourceUrlSchema.optional(),
  itemDate: NewsItemDateSchema.optional(),
  status: NewsStatusSchema.optional(),
});
export type UpdateNewsItemInput = z.infer<typeof UpdateNewsItemSchema>;

export const PublicNewsItemSchema = z.strictObject({
  id: ObjectIdSchema,
  slug: NewsSlugSchema,
  title: z.string(),
  summary: z.string(),
  category: NewsCategorySchema,
  severity: NewsSeveritySchema.nullable().optional(),
  sourceName: z.string(),
  sourceUrl: z.string(),
  itemDate: z.coerce.date(),
});
export type PublicNewsItem = z.infer<typeof PublicNewsItemSchema>;

export const PublicNewsroomQuerySchema = z.strictObject({
  page: z.coerce
    .number()
    .int()
    .min(1, 'Page must be >= 1')
    .max(1000, 'Page must be <= 1000')
    .default(1),
  category: NewsCategorySchema.optional(),
});
export type PublicNewsroomQuery = z.infer<typeof PublicNewsroomQuerySchema>;

export const PublicNewsroomResponseSchema = z.strictObject({
  data: z.array(PublicNewsItemSchema),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  totalPages: z.number().int().min(0),
  availableCategories: z.array(NewsCategorySchema).optional().default([]),
});
export type PublicNewsroomResponse = z.infer<typeof PublicNewsroomResponseSchema>;

export const AdminNewsItemListResponseSchema = z.strictObject({
  data: z.array(NewsItemSchema),
  total: z.number().int().min(0),
});
export type AdminNewsItemListResponse = z.infer<typeof AdminNewsItemListResponseSchema>;

export const AdminNewsItemDetailResponseSchema = z.strictObject({
  data: NewsItemSchema,
});
export type AdminNewsItemDetailResponse = z.infer<typeof AdminNewsItemDetailResponseSchema>;
