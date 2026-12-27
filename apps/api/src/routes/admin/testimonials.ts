import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import {
  ErrorCodes,
  IdParamSchema,
  TestimonialStatusSchema,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Testimonial } from '../../models/Testimonial.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';
import type { RevalidationClient } from '../../services/revalidate.js';
import { toAdminTestimonial } from '../../lib/testimonialMappers.js';
import {
  handleCreateTestimonial,
  handleUpdateTestimonial,
  handleDeleteTestimonial,
} from './testimonialActions.js';
import {
  handlePublishTestimonial,
  handleUnpublishTestimonial,
} from './testimonialStatusActions.js';

const AdminTestimonialsQuerySchema = z.strictObject({
  status: TestimonialStatusSchema.optional(),
  search: z.string().trim().max(100).optional(),
});

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function createAdminTestimonialsRouter(
  env: Env,
  revalidationClient: RevalidationClient,
): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/testimonials' });

  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const lenientLimiter = createLenientAuthRateLimiter({ env });

  router.use(requireAuth);
  router.use(lenientLimiter);

  // GET / - List all testimonials
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const queryResult = AdminTestimonialsQuerySchema.safeParse(req.query);
      if (!queryResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid query parameters',
            details: queryResult.error.format(),
          },
        });
        return;
      }

      const filter: Record<string, unknown> = {};
      if (queryResult.data.status) filter['status'] = queryResult.data.status;
      if (queryResult.data.search) {
        const safe = escapeRegex(queryResult.data.search);
        filter['$or'] = [
          { quote: { $regex: safe, $options: 'i' } },
          { authorName: { $regex: safe, $options: 'i' } },
          { authorRole: { $regex: safe, $options: 'i' } },
          { organization: { $regex: safe, $options: 'i' } },
        ];
      }

      const items = await Testimonial.find(filter).sort({ sortOrder: 1, createdAt: -1 });
      res.status(200).json({
        data: items.map((doc) => toAdminTestimonial(doc)),
        total: items.length,
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /:id - Single testimonial
  router.get('/:id', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' },
        });
        return;
      }

      const item = await Testimonial.findById(paramResult.data.id);
      if (!item) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Testimonial not found' },
        });
        return;
      }

      res.status(200).json({ data: toAdminTestimonial(item) });
    } catch (err) {
      next(err);
    }
  });

  // POST / - Create testimonial
  router.post('/', requireCsrfToken, (req: Request, res: Response, next: NextFunction) => {
    handleCreateTestimonial(req, res, next, env, revalidationClient);
  });

  // PATCH /:id - Update testimonial
  router.patch('/:id', requireCsrfToken, (req: Request, res: Response, next: NextFunction) => {
    handleUpdateTestimonial(req, res, next, env, revalidationClient);
  });

  // POST /:id/publish - Publish testimonial
  router.post('/:id/publish', requireCsrfToken, (req: Request, res: Response, next: NextFunction) => {
    handlePublishTestimonial(req, res, next, env, revalidationClient);
  });

  // POST /:id/unpublish - Unpublish testimonial
  router.post('/:id/unpublish', requireCsrfToken, (req: Request, res: Response, next: NextFunction) => {
    handleUnpublishTestimonial(req, res, next, env, revalidationClient);
  });

  // DELETE /:id - Delete testimonial
  router.delete('/:id', requireCsrfToken, (req: Request, res: Response, next: NextFunction) => {
    handleDeleteTestimonial(req, res, next, env, revalidationClient);
  });

  return router;
}
