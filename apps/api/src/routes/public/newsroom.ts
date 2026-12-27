import { Router, type Request, type Response, type NextFunction } from 'express';
import {
  ErrorCodes,
  PublicNewsroomQuerySchema,
  type NewsCategory,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { NewsItem } from '../../models/NewsItem.js';
import { toPublicNewsItem } from '../../lib/newsroomMappers.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';

export function createPublicNewsroomRouter(_env: Env): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/public/newsroom' });

  const publicLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    limit: 120,
  });
  router.use(publicLimiter);

  // GET / - List all published news items
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsedQuery = PublicNewsroomQuerySchema.safeParse(req.query);
      if (!parsedQuery.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid query parameters',
            details: parsedQuery.error.format(),
          },
        });
        return;
      }

      const { page = 1, category } = parsedQuery.data;
      const limit = 20;
      const skip = (page - 1) * limit;

      const filter: Record<string, unknown> = {
        status: 'published',
      };
      if (category) filter['category'] = category;

      const [total, docs, distinctCategories] = await Promise.all([
        NewsItem.countDocuments(filter),
        NewsItem.find(filter)
          .sort({ itemDate: -1, createdAt: -1 })
          .skip(skip)
          .limit(limit),
        NewsItem.distinct('category', { status: 'published' }),
      ]);

      const totalPages = Math.max(1, Math.ceil(total / limit));
      const availableCategories = (distinctCategories || []) as NewsCategory[];

      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.status(200).json({
        data: docs.map((doc) => toPublicNewsItem(doc)),
        total,
        page,
        totalPages,
        availableCategories,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
