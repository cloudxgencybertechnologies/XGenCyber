import { z } from 'zod';
import {
  BlogCategories,
  PostStatuses,
  AllowedCoverExtensions,
} from '../constants.js';
import { createPlainTextSchema, ObjectIdSchema, SlugSchema } from '../primitives.js';

export const BlogCategorySchema = z.enum(BlogCategories);
export const PostStatusSchema = z.enum(PostStatuses);
export const AllowedCoverExtensionSchema = z.enum(AllowedCoverExtensions);

export function hasBracketPlaceholder(val: string): boolean {
  // Strip standard markdown links [text](url) before checking for bracket placeholders
  const strippedLinks = val.replace(/\[([^\]]*)\]\([^)]*\)/g, '');
  return /\[.*?\]/.test(strippedLinks);
}

export const CoverImageSchema = z.strictObject({
  storedName: z.string().min(1),
  ext: AllowedCoverExtensionSchema,
  mime: z.string().min(1),
  sizeBytes: z.number().int().min(1).max(2 * 1024 * 1024),
  sha256: z.string().regex(/^[0-9a-f]{64}$/, 'Invalid SHA-256 hash'),
  alt: createPlainTextSchema({ min: 1, max: 160 }),
});
export type CoverImage = z.infer<typeof CoverImageSchema>;

export const PostSlugSchema = SlugSchema.refine((v) => v.length <= 80, {
  message: 'Slug must be at most 80 characters',
});

export const PostTitleSchema = createPlainTextSchema({ min: 1, max: 120 }).refine(
  (val) => !hasBracketPlaceholder(val),
  { message: 'Bracket placeholders are forbidden in title' },
);

export const PostExcerptSchema = createPlainTextSchema({ min: 1, max: 300 }).refine(
  (val) => !hasBracketPlaceholder(val),
  { message: 'Bracket placeholders are forbidden in excerpt' },
);

export const PostBodySchema = z
  .string()
  .min(1, 'Body is required')
  .max(60000, 'Body must not exceed 60,000 characters');

export const PostTagSchema = z
  .string()
  .min(1)
  .max(30, 'Tag must not exceed 30 characters')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Tag must be lowercase kebab-case');

export const PostTagsSchema = z.array(PostTagSchema).max(5, 'At most 5 tags allowed');

export const AuthorNameSchema = createPlainTextSchema({ min: 1, max: 80 }).refine(
  (val) => !hasBracketPlaceholder(val),
  { message: 'Bracket placeholders are forbidden in authorName' },
);

export const PostSchema = z.strictObject({
  id: ObjectIdSchema,
  slug: PostSlugSchema,
  title: PostTitleSchema,
  excerpt: PostExcerptSchema,
  body: PostBodySchema,
  category: BlogCategorySchema,
  tags: PostTagsSchema,
  authorName: AuthorNameSchema,
  coverImage: CoverImageSchema.optional().nullable(),
  status: PostStatusSchema,
  publishedAt: z.coerce.date().optional().nullable(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});
export type Post = z.infer<typeof PostSchema>;

export const CreatePostSchema = z.strictObject({
  title: PostTitleSchema,
  slug: PostSlugSchema.optional(),
  excerpt: PostExcerptSchema,
  body: PostBodySchema,
  category: BlogCategorySchema,
  tags: PostTagsSchema.optional().default([]),
  authorName: AuthorNameSchema.optional(),
});
export type CreatePost = z.infer<typeof CreatePostSchema>;

export const UpdatePostSchema = z.strictObject({
  title: PostTitleSchema.optional(),
  slug: PostSlugSchema.optional(),
  excerpt: PostExcerptSchema.optional(),
  body: PostBodySchema.optional(),
  category: BlogCategorySchema.optional(),
  tags: PostTagsSchema.optional(),
  authorName: AuthorNameSchema.optional(),
});
export type UpdatePost = z.infer<typeof UpdatePostSchema>;

export const PublicCoverInfoSchema = z.strictObject({
  alt: z.string().min(1).max(160),
});
export type PublicCoverInfo = z.infer<typeof PublicCoverInfoSchema>;

export const PublicPostCardSchema = z.strictObject({
  id: ObjectIdSchema,
  slug: PostSlugSchema,
  title: z.string().min(1).max(120),
  excerpt: z.string().min(1).max(300),
  category: BlogCategorySchema,
  tags: PostTagsSchema,
  authorName: z.string().min(1).max(80),
  publishedAt: z.coerce.date(),
  readingMinutes: z.number().int().positive(),
  coverImage: PublicCoverInfoSchema.optional().nullable(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});
export type PublicPostCard = z.infer<typeof PublicPostCardSchema>;

export const TocItemSchema = z.strictObject({
  id: z.string().min(1),
  text: z.string().min(1),
  level: z.union([z.literal(2), z.literal(3), z.literal(4)]),
});

export const PublicPostDetailSchema = z.strictObject({
  id: ObjectIdSchema,
  slug: PostSlugSchema,
  title: z.string().min(1).max(120),
  excerpt: z.string().min(1).max(300),
  body: z.string().min(1).max(60000),
  category: BlogCategorySchema,
  tags: PostTagsSchema,
  authorName: z.string().min(1).max(80),
  publishedAt: z.coerce.date(),
  readingMinutes: z.number().int().positive(),
  toc: z.array(TocItemSchema).optional(),
  coverImage: PublicCoverInfoSchema.optional().nullable(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});
export type PublicPostDetail = z.infer<typeof PublicPostDetailSchema>;

export const PublicBlogQuerySchema = z.strictObject({
  page: z.coerce.number().int().positive().max(1000).default(1),
  category: BlogCategorySchema.optional(),
  tag: PostTagSchema.optional(),
});
export type PublicBlogQuery = z.infer<typeof PublicBlogQuerySchema>;

export const AdminPostListResponseSchema = z.strictObject({
  data: z.array(PostSchema),
  total: z.number().int().nonnegative(),
});
export type AdminPostListResponse = z.infer<typeof AdminPostListResponseSchema>;

export const AdminPostDetailResponseSchema = z.strictObject({
  data: PostSchema,
});
export type AdminPostDetailResponse = z.infer<typeof AdminPostDetailResponseSchema>;

export const PublicBlogListResponseSchema = z.strictObject({
  items: z.array(PublicPostCardSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  totalPages: z.number().int().nonnegative(),
  availableCategories: z.array(BlogCategorySchema).optional().default([]),
});
export type PublicBlogListResponse = z.infer<typeof PublicBlogListResponseSchema>;
