import { z } from 'zod';
import { createPlainTextSchema, EmailSchema } from '../primitives.js';

export const SettingKeys = [
  'site.contact',
  'site.social',
  'site.notifications',
  'home.hero',
  'home.trustItems',
  'home.engagement',
  'company.story',
] as const;
export type SettingKey = (typeof SettingKeys)[number];
export const SettingKeySchema = z.enum(SettingKeys);

export const SiteContactSettingSchema = z.strictObject({
  email: EmailSchema,
  phone: createPlainTextSchema({ min: 1, max: 30 }).optional(),
  address: createPlainTextSchema({ min: 1, max: 200, multiline: true }).optional(),
  hours: createPlainTextSchema({ min: 1, max: 100 }).optional(),
  responseTime: createPlainTextSchema({ min: 1, max: 100 }).optional(),
});
export type SiteContactSetting = z.infer<typeof SiteContactSettingSchema>;

export const SiteSocialSettingSchema = z.strictObject({
  linkedin: z.string().trim().url().max(200).optional(),
  github: z.string().trim().url().max(200).optional(),
  x: z.string().trim().url().max(200).optional(),
});
export type SiteSocialSetting = z.infer<typeof SiteSocialSettingSchema>;

export const SiteNotificationsSettingSchema = z.strictObject({
  leadRecipients: z.array(EmailSchema).min(1).max(5),
});
export type SiteNotificationsSetting = z.infer<typeof SiteNotificationsSettingSchema>;

export const HomeHeroHeadlinePartsSchema = z.strictObject({
  regular: createPlainTextSchema({ min: 1, max: 80 }),
  italicAccent: createPlainTextSchema({ min: 1, max: 60 }),
  suffix: createPlainTextSchema({ min: 1, max: 80 }).optional(),
});

export const LinkCtaSchema = z.strictObject({
  label: createPlainTextSchema({ min: 1, max: 40 }),
  href: z.string().trim().min(1).max(200),
});

export const HomeHeroSettingSchema = z.strictObject({
  label: createPlainTextSchema({ min: 1, max: 60 }),
  headlineParts: HomeHeroHeadlinePartsSchema,
  subtext: createPlainTextSchema({ min: 10, max: 300 }),
  primaryCta: LinkCtaSchema,
  secondaryCta: LinkCtaSchema,
  note: createPlainTextSchema({ min: 1, max: 120 }),
});
export type HomeHeroSetting = z.infer<typeof HomeHeroSettingSchema>;

export const HomeTrustItemsSettingSchema = z.tuple([
  createPlainTextSchema({ min: 1, max: 60 }),
  createPlainTextSchema({ min: 1, max: 60 }),
  createPlainTextSchema({ min: 1, max: 60 }),
  createPlainTextSchema({ min: 1, max: 60 }),
]);
export type HomeTrustItemsSetting = z.infer<typeof HomeTrustItemsSettingSchema>;

export const EngagementCardSchema = z.strictObject({
  name: createPlainTextSchema({ min: 1, max: 60 }),
  description: createPlainTextSchema({ min: 1, max: 240 }),
  bullets: z.array(createPlainTextSchema({ min: 1, max: 120 })).min(1).max(6),
  ctaLabel: createPlainTextSchema({ min: 1, max: 40 }),
});

export const HomeEngagementSettingSchema = z.strictObject({
  cards: z.array(EngagementCardSchema).min(1).max(6),
});
export type HomeEngagementSetting = z.infer<typeof HomeEngagementSettingSchema>;

export const CompanyStoryFactSchema = z.strictObject({
  label: createPlainTextSchema({ min: 1, max: 60 }),
  value: createPlainTextSchema({ min: 1, max: 60 }),
});

export const CompanyStorySettingSchema = z.strictObject({
  paragraphs: z
    .array(createPlainTextSchema({ min: 10, max: 800, multiline: true }))
    .min(1)
    .max(6),
  facts: z.array(CompanyStoryFactSchema).max(6).default([]),
});
export type CompanyStorySetting = z.infer<typeof CompanyStorySettingSchema>;

export const SettingSchemaMap = {
  'site.contact': SiteContactSettingSchema,
  'site.social': SiteSocialSettingSchema,
  'site.notifications': SiteNotificationsSettingSchema,
  'home.hero': HomeHeroSettingSchema,
  'home.trustItems': HomeTrustItemsSettingSchema,
  'home.engagement': HomeEngagementSettingSchema,
  'company.story': CompanyStorySettingSchema,
} as const;

export function getSettingSchema(key: string) {
  if (key in SettingSchemaMap) {
    return SettingSchemaMap[key as SettingKey];
  }
  return undefined;
}

export const AdminSettingSchema = z.strictObject({
  key: SettingKeySchema,
  value: z.unknown(),
  revision: z.number().int().min(0),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});
export type AdminSetting = z.infer<typeof AdminSettingSchema>;

export const AdminSettingListResponseSchema = z.strictObject({
  data: z.record(SettingKeySchema, z.unknown()),
});
export type AdminSettingListResponse = z.infer<typeof AdminSettingListResponseSchema>;
