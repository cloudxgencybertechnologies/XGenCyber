import { z } from 'zod';
import { createPlainTextSchema } from '../primitives.js';
import { hasBracketPlaceholder } from './blog.js';

// --- Structured Section Sub-schemas ---

export const ServiceBenefitItemSchema = z.strictObject({
  title: createPlainTextSchema({ min: 3, max: 60 }),
  description: createPlainTextSchema({ min: 10, max: 200 }),
});
export type ServiceBenefitItem = z.infer<typeof ServiceBenefitItemSchema>;

export const ServiceBenefitsSchema = z.strictObject({
  intro: createPlainTextSchema({ min: 0, max: 140 }).optional(),
  items: z.array(ServiceBenefitItemSchema).max(6).default([]),
});
export type ServiceBenefits = z.infer<typeof ServiceBenefitsSchema>;

export const ServiceMethodologyStepSchema = z.strictObject({
  name: createPlainTextSchema({ min: 2, max: 50 }),
  description: createPlainTextSchema({ min: 10, max: 200 }),
});
export type ServiceMethodologyStep = z.infer<typeof ServiceMethodologyStepSchema>;

export const ServiceMethodologySchema = z
  .array(ServiceMethodologyStepSchema)
  .max(6)
  .default([]);
export type ServiceMethodology = z.infer<typeof ServiceMethodologySchema>;

export const ServiceWhyPartnerReasonSchema = z.strictObject({
  title: createPlainTextSchema({ min: 3, max: 60 }),
  supportingLine: createPlainTextSchema({ min: 0, max: 140 }).optional(),
});
export type ServiceWhyPartnerReason = z.infer<typeof ServiceWhyPartnerReasonSchema>;

export const ServiceWhyPartnerSchema = z.strictObject({
  intro: createPlainTextSchema({ min: 0, max: 300 }).optional(),
  reasons: z.array(ServiceWhyPartnerReasonSchema).max(6).default([]),
});
export type ServiceWhyPartner = z.infer<typeof ServiceWhyPartnerSchema>;

export const ServiceDeliverableItemSchema = z.strictObject({
  title: createPlainTextSchema({ min: 3, max: 60 }),
  description: createPlainTextSchema({ min: 0, max: 160 }).optional(),
});
export type ServiceDeliverableItem = z.infer<typeof ServiceDeliverableItemSchema>;

export const ServiceDeliverableItemInputSchema = z.union([
  ServiceDeliverableItemSchema,
  createPlainTextSchema({ min: 1, max: 160 }),
]);

export function validateServiceStructuredPlaceholders(
  data: {
    benefits?: ServiceBenefits;
    methodology?: ServiceMethodologyStep[];
    whyPartner?: ServiceWhyPartner;
    deliverables?: (ServiceDeliverableItem | string)[];
  },
  ctx: z.RefinementCtx,
): void {
  if (data.benefits?.intro && hasBracketPlaceholder(data.benefits.intro)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Bracket placeholders are forbidden in benefits intro',
      path: ['benefits', 'intro'],
    });
  }
  data.benefits?.items?.forEach((item, index) => {
    if (hasBracketPlaceholder(item.title)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Bracket placeholders are forbidden in benefit title',
        path: ['benefits', 'items', index, 'title'],
      });
    }
    if (hasBracketPlaceholder(item.description)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Bracket placeholders are forbidden in benefit description',
        path: ['benefits', 'items', index, 'description'],
      });
    }
  });

  data.methodology?.forEach((step, index) => {
    if (hasBracketPlaceholder(step.name)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Bracket placeholders are forbidden in methodology step name',
        path: ['methodology', index, 'name'],
      });
    }
    if (hasBracketPlaceholder(step.description)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Bracket placeholders are forbidden in methodology step description',
        path: ['methodology', index, 'description'],
      });
    }
  });

  if (data.whyPartner?.intro && hasBracketPlaceholder(data.whyPartner.intro)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Bracket placeholders are forbidden in whyPartner intro',
      path: ['whyPartner', 'intro'],
    });
  }
  data.whyPartner?.reasons?.forEach((reason, index) => {
    if (hasBracketPlaceholder(reason.title)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Bracket placeholders are forbidden in whyPartner reason title',
        path: ['whyPartner', 'reasons', index, 'title'],
      });
    }
    if (reason.supportingLine && hasBracketPlaceholder(reason.supportingLine)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Bracket placeholders are forbidden in whyPartner reason supportingLine',
        path: ['whyPartner', 'reasons', index, 'supportingLine'],
      });
    }
  });

  data.deliverables?.forEach((item, index) => {
    if (typeof item === 'string') {
      if (hasBracketPlaceholder(item)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Bracket placeholders are forbidden in deliverable',
          path: ['deliverables', index],
        });
      }
    } else {
      if (hasBracketPlaceholder(item.title)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Bracket placeholders are forbidden in deliverable title',
          path: ['deliverables', index, 'title'],
        });
      }
      if (item.description && hasBracketPlaceholder(item.description)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Bracket placeholders are forbidden in deliverable description',
          path: ['deliverables', index, 'description'],
        });
      }
    }
  });
}

