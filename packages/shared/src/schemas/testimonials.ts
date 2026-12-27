import { z } from 'zod';
import { TestimonialStatuses } from '../constants.js';
import { createPlainTextSchema, ObjectIdSchema } from '../primitives.js';
import { hasBracketPlaceholder } from './blog.js';

export const MAX_FEATURED_TESTIMONIALS = 3;

const PLACEHOLDER_QUOTE_PATTERNS = [
  /lorem\s+ipsum/i,
  /\blorem\b/i,
  /\bipsum\b/i,
  /your\s+quote\s+here/i,
  /quote\s+here/i,
  /sample\s+quote/i,
  /test\s+quote/i,
  /placeholder\s+quote/i,
  /insert\s+quote/i,
  /your\s+testimonial\s+here/i,
  /testimonial\s+here/i,
];

export function isPlaceholderQuote(val: string): boolean {
  if (!val || typeof val !== 'string') return true;
  if (hasBracketPlaceholder(val)) return true;
  for (const pattern of PLACEHOLDER_QUOTE_PATTERNS) {
    if (pattern.test(val)) return true;
  }
  return false;
}

export function validateTestimonialPublishReadiness(item: {
  quote?: string | null;
  authorName?: string | null;
  authorRole?: string | null;
  organization?: string | null;
  anonymous?: boolean;
  permissionConfirmed?: boolean;
  permissionNote?: string | null;
}): { ready: boolean; errors: string[] } {
  const errors: string[] = [];

  const quote = item.quote?.trim() ?? '';
  if (quote.length < 20) {
    errors.push('Quote must be at least 20 characters.');
  } else if (quote.length > 500) {
    errors.push('Quote must not exceed 500 characters.');
  }
  if (isPlaceholderQuote(quote)) {
    errors.push('Quote must not contain placeholder, lorem ipsum, or sample text.');
  }

  const role = item.authorRole?.trim() ?? '';
  if (role.length < 1) {
    errors.push('Author role is required.');
  } else if (role.length > 80) {
    errors.push('Author role must not exceed 80 characters.');
  }
  if (hasBracketPlaceholder(role)) {
    errors.push('Author role must not contain bracket placeholders.');
  }

  const isAnon = Boolean(item.anonymous);
  const name = item.authorName?.trim() ?? '';
  if (!isAnon) {
    if (name.length < 1) {
      errors.push('Author name is required unless marked anonymous.');
    } else if (name.length > 80) {
      errors.push('Author name must not exceed 80 characters.');
    }
  }
  if (name.length > 0 && hasBracketPlaceholder(name)) {
    errors.push('Author name must not contain bracket placeholders.');
  }

  const org = item.organization?.trim() ?? '';
  if (org.length > 80) {
    errors.push('Organization must not exceed 80 characters.');
  }
  if (org.length > 0 && hasBracketPlaceholder(org)) {
    errors.push('Organization must not contain bracket placeholders.');
  }

  if (!item.permissionConfirmed) {
    errors.push('Written permission confirmation is required before publishing.');
  }

  const note = item.permissionNote?.trim() ?? '';
  if (note.length < 1) {
    errors.push('Permission note is required before publishing.');
  } else if (note.length > 300) {
    errors.push('Permission note must not exceed 300 characters.');
  }

  return {
    ready: errors.length === 0,
    errors,
  };
}

export const TestimonialQuoteSchema = createPlainTextSchema({ min: 20, max: 500 }).refine(
  (val) => !isPlaceholderQuote(val),
  { message: 'Quote must not contain placeholder, sample, or bracketed text' },
);

export const TestimonialAuthorRoleSchema = createPlainTextSchema({ min: 1, max: 80 }).refine(
  (val) => !hasBracketPlaceholder(val),
  { message: 'Bracket placeholders are forbidden in authorRole' },
);

export const TestimonialAuthorNameSchema = createPlainTextSchema({ min: 1, max: 80 }).refine(
  (val) => !hasBracketPlaceholder(val),
  { message: 'Bracket placeholders are forbidden in authorName' },
);

export const TestimonialOrganizationSchema = createPlainTextSchema({ min: 1, max: 80 }).refine(
  (val) => !hasBracketPlaceholder(val),
  { message: 'Bracket placeholders are forbidden in organization' },
);

export const TestimonialPermissionNoteSchema = createPlainTextSchema({ min: 1, max: 300 });

export const ServiceSlugParamSchema = z
  .string()
  .trim()
  .max(80, 'Service slug must be at most 80 characters')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Must be a valid lowercase kebab-case slug');

export const RelatedServiceSlugSchema = ServiceSlugParamSchema.nullable().optional();

export const TestimonialStatusSchema = z.enum(TestimonialStatuses);

export const CreateTestimonialSchema = z.strictObject({
  quote: TestimonialQuoteSchema,
  authorName: z.string().trim().max(80).nullable().optional(),
  authorRole: TestimonialAuthorRoleSchema,
  organization: z.string().trim().max(80).nullable().optional(),
  anonymous: z.boolean().default(false),
  relatedServiceSlug: RelatedServiceSlugSchema,
  permissionConfirmed: z.boolean().default(false),
  permissionNote: z.string().trim().max(300).nullable().optional(),
  featured: z.boolean().default(false),
  sortOrder: z.coerce.number().int().default(0),
  status: TestimonialStatusSchema.optional().default('draft'),
}).superRefine((data, ctx) => {
  if (!data.anonymous && (!data.authorName || data.authorName.trim().length === 0)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Author name is required unless marked anonymous',
      path: ['authorName'],
    });
  }
  if (data.authorName && hasBracketPlaceholder(data.authorName)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Bracket placeholders are forbidden in authorName',
      path: ['authorName'],
    });
  }
  if (data.organization && hasBracketPlaceholder(data.organization)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Bracket placeholders are forbidden in organization',
      path: ['organization'],
    });
  }
  if (data.permissionConfirmed && (!data.permissionNote || data.permissionNote.trim().length === 0)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Permission note is required when permission is confirmed',
      path: ['permissionNote'],
    });
  }
  if (data.status === 'published') {
    const readiness = validateTestimonialPublishReadiness(data);
    if (!readiness.ready) {
      for (const err of readiness.errors) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: err,
        });
      }
    }
  }
});
export type CreateTestimonialInput = z.infer<typeof CreateTestimonialSchema>;

export const UpdateTestimonialSchema = z.strictObject({
  quote: TestimonialQuoteSchema.optional(),
  authorName: z.string().trim().max(80).nullable().optional(),
  authorRole: TestimonialAuthorRoleSchema.optional(),
  organization: z.string().trim().max(80).nullable().optional(),
  anonymous: z.boolean().optional(),
  relatedServiceSlug: RelatedServiceSlugSchema,
  permissionConfirmed: z.boolean().optional(),
  permissionNote: z.string().trim().max(300).nullable().optional(),
  featured: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
  status: TestimonialStatusSchema.optional(),
}).superRefine((data, ctx) => {
  if (data.authorName && hasBracketPlaceholder(data.authorName)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Bracket placeholders are forbidden in authorName',
      path: ['authorName'],
    });
  }
  if (data.organization && hasBracketPlaceholder(data.organization)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Bracket placeholders are forbidden in organization',
      path: ['organization'],
    });
  }
  if (data.permissionConfirmed === true && data.permissionNote !== undefined) {
    if (!data.permissionNote || data.permissionNote.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Permission note is required when permission is confirmed',
        path: ['permissionNote'],
      });
    }
  }
});
export type UpdateTestimonialInput = z.infer<typeof UpdateTestimonialSchema>;

export const AdminTestimonialSchema = z.strictObject({
  id: ObjectIdSchema,
  quote: z.string(),
  authorName: z.string().nullable().optional(),
  authorRole: z.string(),
  organization: z.string().nullable().optional(),
  anonymous: z.boolean(),
  relatedServiceSlug: z.string().nullable().optional(),
  permissionConfirmed: z.boolean(),
  permissionNote: z.string().nullable().optional(),
  featured: z.boolean(),
  sortOrder: z.number().int(),
  status: TestimonialStatusSchema,
  publishedAt: z.coerce.date().nullable(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type AdminTestimonial = z.infer<typeof AdminTestimonialSchema>;

export const AdminTestimonialListResponseSchema = z.strictObject({
  data: z.array(AdminTestimonialSchema),
  total: z.number().int().min(0),
});
export type AdminTestimonialListResponse = z.infer<typeof AdminTestimonialListResponseSchema>;

export const AdminTestimonialDetailResponseSchema = z.strictObject({
  data: AdminTestimonialSchema,
});
export type AdminTestimonialDetailResponse = z.infer<typeof AdminTestimonialDetailResponseSchema>;

export const PublicTestimonialSchema = z.strictObject({
  quote: z.string(),
  displayName: z.string().nullable(),
  authorRole: z.string(),
  organization: z.string().nullable().optional(),
  relatedServiceSlug: z.string().nullable().optional(),
  featured: z.boolean(),
});
export type PublicTestimonial = z.infer<typeof PublicTestimonialSchema>;

export const PublicTestimonialsQuerySchema = z.strictObject({
  service: ServiceSlugParamSchema.optional(),
});
export type PublicTestimonialsQuery = z.infer<typeof PublicTestimonialsQuerySchema>;

export const PublicTestimonialsResponseSchema = z.strictObject({
  data: z.array(PublicTestimonialSchema),
  total: z.number().int().min(0),
});
export type PublicTestimonialsResponse = z.infer<typeof PublicTestimonialsResponseSchema>;
