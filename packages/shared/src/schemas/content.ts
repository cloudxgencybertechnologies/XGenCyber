import { z } from 'zod';
import { FaqScopes, ServiceStatuses } from '../constants.js';
import { createPlainTextSchema, ObjectIdSchema } from '../primitives.js';

export const ContentStatusSchema = z.enum(ServiceStatuses);
export const FaqScopeSchema = z.enum(FaqScopes);

// --- TeamMember Schemas ---

export const CreateTeamMemberSchema = z.strictObject({
  name: createPlainTextSchema({ min: 2, max: 80 }),
  roleTitle: createPlainTextSchema({ min: 1, max: 80 }),
  bio: createPlainTextSchema({ min: 1, max: 400, multiline: true }),
  credentials: z.array(createPlainTextSchema({ min: 1, max: 60 })).max(6).default([]),
  order: z.number().int().default(0),
  status: ContentStatusSchema.default('draft'),
});
export type CreateTeamMember = z.infer<typeof CreateTeamMemberSchema>;

export const UpdateTeamMemberSchema = z.strictObject({
  name: createPlainTextSchema({ min: 2, max: 80 }).optional(),
  roleTitle: createPlainTextSchema({ min: 1, max: 80 }).optional(),
  bio: createPlainTextSchema({ min: 1, max: 400, multiline: true }).optional(),
  credentials: z.array(createPlainTextSchema({ min: 1, max: 60 })).max(6).optional(),
  order: z.number().int().optional(),
  status: ContentStatusSchema.optional(),
});
export type UpdateTeamMember = z.infer<typeof UpdateTeamMemberSchema>;

export const TeamMemberSchema = CreateTeamMemberSchema.extend({
  id: ObjectIdSchema,
  initials: z.string().min(1).max(4),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
  revision: z.number().int().default(0),
});
export type TeamMember = z.infer<typeof TeamMemberSchema>;

export const PublicTeamMemberSchema = z.strictObject({
  id: ObjectIdSchema,
  name: z.string(),
  roleTitle: z.string(),
  bio: z.string(),
  credentials: z.array(z.string()),
  initials: z.string(),
  order: z.number().int(),
});
export type PublicTeamMember = z.infer<typeof PublicTeamMemberSchema>;

// --- Faq Schemas ---

export const CreateFaqSchema = z.strictObject({
  question: createPlainTextSchema({ min: 1, max: 160 }),
  answer: createPlainTextSchema({ min: 1, max: 800, multiline: true }),
  scope: FaqScopeSchema,
  order: z.number().int().default(0),
  status: ContentStatusSchema.default('draft'),
});
export type CreateFaq = z.infer<typeof CreateFaqSchema>;

export const UpdateFaqSchema = z.strictObject({
  question: createPlainTextSchema({ min: 1, max: 160 }).optional(),
  answer: createPlainTextSchema({ min: 1, max: 800, multiline: true }).optional(),
  scope: FaqScopeSchema.optional(),
  order: z.number().int().optional(),
  status: ContentStatusSchema.optional(),
});
export type UpdateFaq = z.infer<typeof UpdateFaqSchema>;

export const FaqSchema = CreateFaqSchema.extend({
  id: ObjectIdSchema,
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
  revision: z.number().int().default(0),
});
export type Faq = z.infer<typeof FaqSchema>;

export const PublicFaqSchema = z.strictObject({
  id: ObjectIdSchema,
  question: z.string(),
  answer: z.string(),
  scope: FaqScopeSchema,
  order: z.number().int(),
});
export type PublicFaq = z.infer<typeof PublicFaqSchema>;
