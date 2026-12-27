import { z } from 'zod';
import { Categories, IconKeys, ServiceStatuses } from '../constants.js';
import { createPlainTextSchema, ObjectIdSchema, SlugSchema } from '../primitives.js';
import {
  ServiceBenefitItemSchema,
  ServiceBenefitsSchema,
  ServiceMethodologyStepSchema,
  ServiceMethodologySchema,
  ServiceWhyPartnerReasonSchema,
  ServiceWhyPartnerSchema,
  ServiceDeliverableItemSchema,
  ServiceDeliverableItemInputSchema,
  validateServiceStructuredPlaceholders,
  type ServiceBenefitItem,
  type ServiceBenefits,
  type ServiceMethodologyStep,
  type ServiceMethodology,
  type ServiceWhyPartnerReason,
  type ServiceWhyPartner,
  type ServiceDeliverableItem,
} from './serviceSections.js';

export {
  ServiceBenefitItemSchema,
  ServiceBenefitsSchema,
  ServiceMethodologyStepSchema,
  ServiceMethodologySchema,
  ServiceWhyPartnerReasonSchema,
  ServiceWhyPartnerSchema,
  ServiceDeliverableItemSchema,
  ServiceDeliverableItemInputSchema,
  validateServiceStructuredPlaceholders,
  type ServiceBenefitItem,
  type ServiceBenefits,
  type ServiceMethodologyStep,
  type ServiceMethodology,
  type ServiceWhyPartnerReason,
  type ServiceWhyPartner,
  type ServiceDeliverableItem,
};

export const CategorySchema = z.enum(Categories);
export const ServiceStatusSchema = z.enum(ServiceStatuses);
export const IconKeySchema = z.enum(IconKeys);

// --- ServiceGroup Schemas ---

export const ServiceGroupSchema = z.strictObject({
  id: ObjectIdSchema,
  name: createPlainTextSchema({ min: 2, max: 60 }),
  slug: SlugSchema,
  category: CategorySchema,
  order: z.number().int().default(0),
  revision: z.number().int().default(0),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});
export type ServiceGroup = z.infer<typeof ServiceGroupSchema>;

export const CreateServiceGroupSchema = z.strictObject({
  name: createPlainTextSchema({ min: 2, max: 60 }),
  slug: SlugSchema,
  category: CategorySchema,
  order: z.number().int().default(0),
});
export type CreateServiceGroup = z.infer<typeof CreateServiceGroupSchema>;

export const UpdateServiceGroupSchema = z.strictObject({
  name: createPlainTextSchema({ min: 2, max: 60 }).optional(),
  slug: SlugSchema.optional(),
  order: z.number().int().optional(),
});
export type UpdateServiceGroup = z.infer<typeof UpdateServiceGroupSchema>;

// --- Service Sub-item Schemas ---

export const ServiceAudienceItemSchema = z.strictObject({
  title: createPlainTextSchema({ min: 1, max: 60 }),
  text: createPlainTextSchema({ min: 1, max: 240 }),
});
export type ServiceAudienceItem = z.infer<typeof ServiceAudienceItemSchema>;

export const ServiceProcessStepSchema = z.strictObject({
  title: createPlainTextSchema({ min: 1, max: 60 }),
  text: createPlainTextSchema({ min: 1, max: 300 }),
});
export type ServiceProcessStep = z.infer<typeof ServiceProcessStepSchema>;

export const ServiceFaqItemSchema = z.strictObject({
  question: createPlainTextSchema({ min: 1, max: 160 }),
  answer: createPlainTextSchema({ min: 1, max: 800, multiline: true }),
});
export type ServiceFaqItem = z.infer<typeof ServiceFaqItemSchema>;

export const ServiceSeoSchema = z.strictObject({
  title: createPlainTextSchema({ min: 1, max: 60 }).optional(),
  description: createPlainTextSchema({ min: 1, max: 160 }).optional(),
});
export type ServiceSeo = z.infer<typeof ServiceSeoSchema>;

// --- Service Core Schemas ---

export const CreateServiceSchema = z.strictObject({
  title: createPlainTextSchema({ min: 3, max: 90 }),
  slug: SlugSchema,
  category: CategorySchema,
  group: ObjectIdSchema,
  summary: createPlainTextSchema({ min: 20, max: 160 }),
  overview: z
    .array(createPlainTextSchema({ min: 1, max: 800, multiline: true }))
    .min(1)
    .max(4),
  audience: z.array(ServiceAudienceItemSchema).max(4).default([]),
  deliverables: z.array(ServiceDeliverableItemInputSchema).max(8).default([]),
  processSteps: z.array(ServiceProcessStepSchema).max(8).default([]),
  standards: z.array(createPlainTextSchema({ min: 1, max: 40 })).max(10).default([]),
  faqs: z.array(ServiceFaqItemSchema).max(8).default([]),
  iconKey: IconKeySchema,
  relatedServices: z.array(ObjectIdSchema).max(3).default([]),
  order: z.number().int().default(0),
  seo: ServiceSeoSchema.optional(),
  benefits: ServiceBenefitsSchema.optional(),
  methodology: ServiceMethodologySchema.optional(),
  whyPartner: ServiceWhyPartnerSchema.optional(),
});
export type CreateService = z.infer<typeof CreateServiceSchema>;

export const UpdateServiceSchema = z.strictObject({
  title: createPlainTextSchema({ min: 3, max: 90 }).optional(),
  slug: SlugSchema.optional(),
  group: ObjectIdSchema.optional(),
  summary: createPlainTextSchema({ min: 20, max: 160 }).optional(),
  overview: z
    .array(createPlainTextSchema({ min: 1, max: 800, multiline: true }))
    .min(1)
    .max(4)
    .optional(),
  audience: z.array(ServiceAudienceItemSchema).max(4).optional(),
  deliverables: z.array(ServiceDeliverableItemInputSchema).max(8).optional(),
  processSteps: z.array(ServiceProcessStepSchema).max(8).optional(),
  standards: z.array(createPlainTextSchema({ min: 1, max: 40 })).max(10).optional(),
  faqs: z.array(ServiceFaqItemSchema).max(8).optional(),
  iconKey: IconKeySchema.optional(),
  relatedServices: z.array(ObjectIdSchema).max(3).optional(),
  order: z.number().int().optional(),
  seo: ServiceSeoSchema.optional(),
  benefits: ServiceBenefitsSchema.optional(),
  methodology: ServiceMethodologySchema.optional(),
  whyPartner: ServiceWhyPartnerSchema.optional(),
});
export type UpdateService = z.infer<typeof UpdateServiceSchema>;

export const ServiceSchema = CreateServiceSchema.extend({
  id: ObjectIdSchema,
  status: ServiceStatusSchema.default('draft'),
  revision: z.number().int().default(0),
  publishedAt: z.coerce.date().nullable().optional(),
  createdBy: ObjectIdSchema.optional(),
  updatedBy: ObjectIdSchema.optional(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
});
export type Service = z.infer<typeof ServiceSchema>;

export const AdminServicesQuerySchema = z.strictObject({
  status: ServiceStatusSchema.optional(),
  category: CategorySchema.optional(),
  q: createPlainTextSchema({ min: 1, max: 100 }).optional(),
  page: z.coerce.number().int().min(1).default(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(200).optional(),
});
export type AdminServicesQuery = z.infer<typeof AdminServicesQuerySchema>;

export const AdminServiceListItemSchema = z.strictObject({
  id: ObjectIdSchema,
  title: z.string(),
  slug: SlugSchema,
  category: CategorySchema,
  group: ObjectIdSchema,
  order: z.number().int(),
  status: ServiceStatusSchema,
  publishedAt: z.coerce.date().nullable().optional(),
  createdAt: z.coerce.date().optional(),
  updatedAt: z.coerce.date().optional(),
  revision: z.number().int(),
});
export type AdminServiceListItem = z.infer<typeof AdminServiceListItemSchema>;

export const AdminServiceDetailSchema = ServiceSchema;
export type AdminServiceDetail = z.infer<typeof AdminServiceDetailSchema>;

// --- Public Read Schemas (Never leak draft status or internal user IDs) ---

export const PublicServiceGroupRefSchema = z.strictObject({
  slug: SlugSchema,
  name: z.string(),
});
export type PublicServiceGroupRef = z.infer<typeof PublicServiceGroupRefSchema>;

export const PublicServiceGroupSchema = z.strictObject({
  slug: SlugSchema,
  name: z.string(),
  category: CategorySchema,
  order: z.number().int(),
});
export type PublicServiceGroup = z.infer<typeof PublicServiceGroupSchema>;

export const PublicServiceCardSchema = z.strictObject({
  title: z.string(),
  slug: SlugSchema,
  category: CategorySchema,
  group: PublicServiceGroupRefSchema,
  summary: z.string(),
  iconKey: IconKeySchema,
  order: z.number().int(),
});
export type PublicServiceCard = z.infer<typeof PublicServiceCardSchema>;

export const PublicServiceDetailSchema = z.strictObject({
  title: z.string(),
  slug: SlugSchema,
  category: CategorySchema,
  group: PublicServiceGroupRefSchema,
  summary: z.string(),
  overview: z.array(z.string()),
  audience: z.array(ServiceAudienceItemSchema),
  deliverables: z.array(z.union([ServiceDeliverableItemSchema, z.string()])),
  processSteps: z.array(ServiceProcessStepSchema),
  standards: z.array(z.string()),
  faqs: z.array(ServiceFaqItemSchema),
  iconKey: IconKeySchema,
  relatedServices: z.array(PublicServiceCardSchema),
  seo: ServiceSeoSchema.optional(),
  publishedAt: z.coerce.date().nullable(),
  benefits: ServiceBenefitsSchema.optional(),
  methodology: ServiceMethodologySchema.optional(),
  whyPartner: ServiceWhyPartnerSchema.optional(),
});
export type PublicServiceDetail = z.infer<typeof PublicServiceDetailSchema>;

// --- Publish Validation Schema (Enforces publish readiness) ---
export const ServicePublishValidationSchema = z
  .strictObject({
    summary: createPlainTextSchema({ min: 20, max: 160 }),
    overview: z
      .array(createPlainTextSchema({ min: 1, max: 800, multiline: true }))
      .min(1, 'Publishing requires at least one overview paragraph'),
    group: ObjectIdSchema,
    iconKey: IconKeySchema,
    benefits: ServiceBenefitsSchema.optional(),
    methodology: ServiceMethodologySchema.optional(),
    whyPartner: ServiceWhyPartnerSchema.optional(),
    deliverables: z.array(ServiceDeliverableItemInputSchema).max(8).optional(),
  })
  .superRefine((data, ctx) => {
    validateServiceStructuredPlaceholders(data, ctx);
  });

export const ReorderServiceItemSchema = z.strictObject({
  id: ObjectIdSchema,
  order: z.number().int(),
  group: ObjectIdSchema.optional(),
});

export const ReorderServicesRequestSchema = z
  .array(ReorderServiceItemSchema)
  .max(200, 'Reorder list cannot exceed 200 items')
  .refine(
    (items) => {
      const ids = new Set(items.map((i) => i.id));
      return ids.size === items.length;
    },
    { message: 'Reorder item IDs must be unique' },
  );
export type ReorderServicesRequest = z.infer<typeof ReorderServicesRequestSchema>;
