import { z } from 'zod';
import { InterestCategories, LeadStatuses } from '../constants.js';
import { createPlainTextSchema, EmailSchema, ObjectIdSchema, SlugSchema } from '../primitives.js';

export const LeadStatusSchema = z.enum(LeadStatuses);
export const InterestCategorySchema = z.enum(InterestCategories);

export const PublicLeadSubmissionSchema = z.strictObject({
  name: createPlainTextSchema({ min: 2, max: 100 }),
  email: EmailSchema,
  company: createPlainTextSchema({ min: 1, max: 120 }).optional(),
  phone: createPlainTextSchema({ min: 1, max: 30 }).optional(),
  interestCategory: InterestCategorySchema,
  serviceSlug: SlugSchema.optional(),
  message: createPlainTextSchema({ min: 10, max: 2000, multiline: true, allowTags: true }),
  consent: z.literal(true, {
    message: 'Consent to privacy policy is required',
  }),
  turnstileToken: z
    .string()
    .trim()
    .min(1, 'CAPTCHA verification token is required')
    .max(4096, 'CAPTCHA token exceeds maximum permitted length'), // Bound to 4096 characters per application constraint (our own bound)
  website: z.string().max(100).default(''), // Honeypot field (must be empty on valid submissions)
});
export type PublicLeadSubmission = z.infer<typeof PublicLeadSubmissionSchema>;

export const LeadNoteSchema = z.strictObject({
  authorId: ObjectIdSchema,
  text: createPlainTextSchema({ min: 1, max: 1000, multiline: true }),
  at: z.coerce.date(),
});
export type LeadNote = z.infer<typeof LeadNoteSchema>;

export const AddLeadNoteRequestSchema = z.strictObject({
  text: createPlainTextSchema({ min: 1, max: 1000, multiline: true }),
});
export type AddLeadNoteRequest = z.infer<typeof AddLeadNoteRequestSchema>;

export const UpdateLeadStatusRequestSchema = z.strictObject({
  status: LeadStatusSchema,
});
export type UpdateLeadStatusRequest = z.infer<typeof UpdateLeadStatusRequestSchema>;

export const LeadConsentRecordSchema = z.strictObject({
  accepted: z.literal(true),
  at: z.coerce.date(),
  policyVersion: z.string(),
});

export const LeadSourceRecordSchema = z.strictObject({
  page: z.string().max(200),
  ipHash: z.string(),
  userAgent: z.string().max(200),
});

export const LeadSchema = z.strictObject({
  id: ObjectIdSchema,
  name: createPlainTextSchema({ min: 2, max: 100 }),
  email: EmailSchema,
  company: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  interestCategory: InterestCategorySchema,
  service: ObjectIdSchema.nullable().optional(),
  serviceTitleSnapshot: z.string().nullable().optional(),
  message: createPlainTextSchema({ min: 10, max: 2000, multiline: true, allowTags: true }),
  consent: LeadConsentRecordSchema,
  status: LeadStatusSchema,
  notes: z.array(LeadNoteSchema).default([]),
  source: LeadSourceRecordSchema,
  expiresAt: z.coerce.date(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  revision: z.number().int().default(0),
});
export type Lead = z.infer<typeof LeadSchema>;

export const AdminLeadsQuerySchema = z
  .strictObject({
    status: LeadStatusSchema.optional(),
    interestCategory: InterestCategorySchema.optional(),
    q: z.string().trim().max(100).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine(
    (data) => {
      if (data.from && data.to && data.from > data.to) {
        return false;
      }
      return true;
    },
    { message: 'from date cannot be after to date', path: ['from'] },
  );
export type AdminLeadsQuery = z.infer<typeof AdminLeadsQuerySchema>;

export const AdminLeadListItemSchema = z.strictObject({
  id: ObjectIdSchema,
  createdAt: z.coerce.date(),
  name: z.string(),
  email: EmailSchema,
  company: z.string().nullable().optional(),
  interestCategory: InterestCategorySchema,
  serviceTitleSnapshot: z.string().nullable().optional(),
  status: LeadStatusSchema,
  revision: z.number().int(),
  noteCount: z.number().int().min(0).max(100),
});
export type AdminLeadListItem = z.infer<typeof AdminLeadListItemSchema>;

export const AdminLeadDetailSchema = z.strictObject({
  id: ObjectIdSchema,
  name: createPlainTextSchema({ min: 2, max: 100 }),
  email: EmailSchema,
  company: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  interestCategory: InterestCategorySchema,
  service: ObjectIdSchema.nullable().optional(),
  serviceTitleSnapshot: z.string().nullable().optional(),
  message: z.string(),
  consent: LeadConsentRecordSchema,
  status: LeadStatusSchema,
  notes: z.array(LeadNoteSchema).default([]),
  source: z.strictObject({
    page: z.string().max(200),
  }),
  expiresAt: z.coerce.date(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
  revision: z.number().int(),
});
export type AdminLeadDetail = z.infer<typeof AdminLeadDetailSchema>;
