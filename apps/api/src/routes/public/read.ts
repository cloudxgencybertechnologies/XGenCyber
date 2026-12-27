import { Router, type Request, type Response, type NextFunction } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  CategorySchema,
  SlugSchema,
  FaqScopeSchema,
  SettingSchemaMap,
  ErrorCodes,
  type SettingKey,
} from '@site/shared';
import { ServiceGroup } from '../../models/ServiceGroup.js';
import { Service } from '../../models/Service.js';
import { Setting } from '../../models/Setting.js';
import { TeamMember } from '../../models/TeamMember.js';
import { Faq } from '../../models/Faq.js';
import {
  toPublicServiceCard,
  toPublicServiceDetail,
  toPublicTeamMember,
  toPublicFaq,
} from '../../lib/mappers.js';
import { validate } from '../../middleware/validate.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';
import { logger } from '../../lib/logger.js';

export const PUBLIC_SETTING_KEYS = [
  'site.contact',
  'site.social',
  'home.hero',
  'home.trustItems',
  'home.engagement',
  'company.story',
] as const;

const PublicServicesQuerySchema = z
  .strictObject({
    category: CategorySchema.optional(),
    group: SlugSchema.optional(),
  })
  .refine((data) => !(data.group && !data.category), {
    message: 'category is required when group is provided',
    path: ['category'],
  });

const PublicFaqsQuerySchema = z.strictObject({
  scope: FaqScopeSchema.optional(),
});

const ServiceSlugParamsSchema = z.strictObject({
  slug: SlugSchema,
});

export function createPublicReadRouter(): Router {
  const router = Router();

  // Apply public in-memory rate limiter: 120 requests/min per IP; no CORS headers applied
  router.use(createRateLimiter({ windowMs: 60000, limit: 120 }));

  /**
   * GET /api/v1/public/groups
   * Returns list of service groups formatted as { slug, name, category, order }.
   */
  router.get(
    '/groups',
    async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const rawGroups = await ServiceGroup.find({}).sort({ order: 1 }).limit(200).lean();
        const groups = rawGroups.map((g) => ({
          slug: g.slug,
          name: g.name,
          category: g.category,
          order: g.order,
        }));
        res.status(200).json({ data: groups });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/v1/public/services
   * Returns published service cards filtered by category and/or group slug.
   */
  router.get(
    '/services',
    validate({ query: PublicServicesQuerySchema }),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = (req.validated?.query ?? req.query) as z.infer<typeof PublicServicesQuerySchema>;

        const filter: Record<string, unknown> = { status: 'published' };

        if (query.category) {
          filter.category = query.category;
        }

        if (query.group) {
          const groupDoc = await ServiceGroup.findOne({
            slug: query.group,
            category: query.category,
          }).lean();

          if (!groupDoc) {
            res.status(200).json({ data: [] });
            return;
          }
          filter.group = groupDoc._id;
        }

        const rawServices = await Service.find(filter)
          .sort({ order: 1 })
          .limit(200)
          .populate('group')
          .lean();

        const cards = rawServices.map(toPublicServiceCard);
        res.status(200).json({ data: cards });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/v1/public/services/:slug
   * Returns full public detail for a published service, including published-only related services.
   * Draft and unknown slug return a byte-identical 404.
   */
  router.get(
    '/services/:slug',
    validate({ params: ServiceSlugParamsSchema }),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const params = (req.validated?.params ?? req.params) as z.infer<typeof ServiceSlugParamsSchema>;

        const service = await Service.findOne({
          slug: params.slug,
          status: 'published',
        })
          .populate('group')
          .lean();

        if (!service) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Not found',
            },
          });
          return;
        }

        let publishedRelated: unknown[] = [];
        if (service.relatedServices && service.relatedServices.length > 0) {
          publishedRelated = await Service.find({
            _id: mongoose.trusted({ $in: service.relatedServices }),
            status: 'published',
          })
            .sort({ order: 1 })
            .limit(3)
            .populate('group')
            .lean();
        }

        const detail = toPublicServiceDetail({
          ...service,
          relatedServices: publishedRelated,
        });
        res.status(200).json({ data: detail });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/v1/public/settings
   * Returns public settings matching PUBLIC_SETTING_KEYS allowlist.
   * Never leaks site.notifications. Invalid stored settings are omitted and logged.
   */
  router.get(
    '/settings',
    async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const stored = await Setting.find({
          key: mongoose.trusted({ $in: [...PUBLIC_SETTING_KEYS] }),
        }).lean();

        const data: Record<string, unknown> = {};
        for (const doc of stored) {
          const schema = SettingSchemaMap[doc.key as SettingKey];
          if (!schema) continue;

          const parsed = schema.safeParse(doc.value);
          if (parsed.success) {
            data[doc.key] = parsed.data;
          } else {
            logger.warn({ settingKey: doc.key }, 'Invalid stored setting omitted from public response');
          }
        }

        res.status(200).json({ data });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/v1/public/team
   * Returns published team members.
   */
  router.get(
    '/team',
    async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const rawTeam = await TeamMember.find({ status: 'published' })
          .sort({ order: 1 })
          .limit(200)
          .lean();

        const team = rawTeam.map(toPublicTeamMember);
        res.status(200).json({ data: team });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /api/v1/public/faqs
   * Returns published FAQs, optionally filtered by scope.
   */
  router.get(
    '/faqs',
    validate({ query: PublicFaqsQuerySchema }),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const query = (req.validated?.query ?? req.query) as z.infer<typeof PublicFaqsQuerySchema>;

        const filter: Record<string, unknown> = { status: 'published' };
        if (query.scope) {
          filter.scope = query.scope;
        }

        const rawFaqs = await Faq.find(filter)
          .sort({ order: 1 })
          .limit(200)
          .lean();

        const faqs = rawFaqs.map(toPublicFaq);
        res.status(200).json({ data: faqs });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
