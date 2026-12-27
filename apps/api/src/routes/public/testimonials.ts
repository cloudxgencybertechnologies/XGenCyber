import { Router, type Request, type Response, type NextFunction } from 'express';
import {
  ErrorCodes,
  PublicTestimonialsQuerySchema,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Testimonial } from '../../models/Testimonial.js';
import { toPublicTestimonial } from '../../lib/testimonialMappers.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';

export function createPublicTestimonialsRouter(_env: Env): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/public/testimonials' });

  const publicLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    limit: 120,
  });
  router.use(publicLimiter);

  // GET / - List all published testimonials
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsedQuery = PublicTestimonialsQuerySchema.safeParse(req.query);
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

      const filter: Record<string, unknown> = {
        status: 'published',
      };
      if (parsedQuery.data.service) {
        filter['relatedServiceSlug'] = parsedQuery.data.service;
      }

      const docs = await Testimonial.find(filter)
        .sort({ sortOrder: 1, publishedAt: -1 })
        .limit(100);

      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.status(200).json({
        data: docs.map((doc) => toPublicTestimonial(doc)),
        total: docs.length,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

