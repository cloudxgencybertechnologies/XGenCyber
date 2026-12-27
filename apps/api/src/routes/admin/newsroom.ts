import { Router, type Request, type Response, type NextFunction } from 'express';
import type { Types } from 'mongoose';
import { z } from 'zod';
import {
  ErrorCodes,
  IdParamSchema,
  NewsCategorySchema,
  NewsStatusSchema,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { NewsItem } from '../../models/NewsItem.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';
import {
  buildNewsroomRevalidationPaths,
  type RevalidationClient,
} from '../../services/revalidate.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { toAdminNewsItem } from '../../lib/newsroomMappers.js';
import {
  handleCreateNewsItem,
  handleUpdateNewsItem,
} from './newsroomActions.js';
import { handlePublishNewsItem } from './newsroomStatusActions.js';

const AdminNewsroomQuerySchema = z.strictObject({
  status: NewsStatusSchema.optional(),
  category: NewsCategorySchema.optional(),
  search: z.string().trim().max(100).optional(),
});

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function createAdminNewsroomRouter(
  env: Env,
  revalidationClient: RevalidationClient,
): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/newsroom' });

  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const lenientLimiter = createLenientAuthRateLimiter({ env });

  router.use(lenientLimiter);
  router.use(requireAuth);

  // GET / - List all news items
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const queryResult = AdminNewsroomQuerySchema.safeParse(req.query);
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
      if (queryResult.data.category) filter['category'] = queryResult.data.category;
      if (queryResult.data.search) {
        const safe = escapeRegex(queryResult.data.search);
        filter['$or'] = [
          { title: { $regex: safe, $options: 'i' } },
          { summary: { $regex: safe, $options: 'i' } },
          { sourceName: { $regex: safe, $options: 'i' } },
        ];
      }

      const items = await NewsItem.find(filter).sort({ itemDate: -1, createdAt: -1 });
      res.status(200).json({
        data: items.map((doc) => toAdminNewsItem(doc)),
        total: items.length,
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /:id - Single news item
  router.get('/:id', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' },
        });
        return;
      }

      const item = await NewsItem.findById(paramResult.data.id);
      if (!item) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'News item not found' },
        });
        return;
      }

      res.status(200).json({ data: toAdminNewsItem(item) });
    } catch (err) {
      next(err);
    }
  });

  // POST / - Create news item
  router.post('/', requireCsrfToken, (req, res, next) =>
    handleCreateNewsItem(req, res, next, env, revalidationClient),
  );

  // PUT /:id - Update news item
  router.put('/:id', requireCsrfToken, (req, res, next) =>
    handleUpdateNewsItem(req, res, next, env, revalidationClient),
  );

  // PATCH /:id - Update news item
  router.patch('/:id', requireCsrfToken, (req, res, next) =>
    handleUpdateNewsItem(req, res, next, env, revalidationClient),
  );

  // POST /:id/publish - Publish news item
  router.post('/:id/publish', requireCsrfToken, (req, res, next) =>
    handlePublishNewsItem(req, res, next, env, revalidationClient, true),
  );

  // POST /:id/unpublish - Unpublish news item
  router.post('/:id/unpublish', requireCsrfToken, (req, res, next) =>
    handlePublishNewsItem(req, res, next, env, revalidationClient, false),
  );

  // DELETE /:id - Delete news item
  router.delete('/:id', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' },
        });
        return;
      }

      const item = await NewsItem.findById(paramResult.data.id);
      if (!item) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'News item not found' },
        });
        return;
      }

      const wasPublished = item.status === 'published';
      await NewsItem.findByIdAndDelete(item._id);

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
      await logAuditEvent({
        action: 'newsroom.delete',
        entityType: 'NewsItem',
        entityId: String(item._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [{ field: 'deleted', to: 'true' }],
        ipHash,
        userAgent: req.get('user-agent'),
      });

      if (wasPublished) {
        void revalidationClient.revalidate(buildNewsroomRevalidationPaths());
      }

      res.status(200).json({ success: true, data: { success: true } });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
