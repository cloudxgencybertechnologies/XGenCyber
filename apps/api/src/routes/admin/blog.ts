import { Router, type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  ErrorCodes,
  IdParamSchema,
  BlogCategorySchema,
  PostStatusSchema,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Post } from '../../models/Post.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';
import type { RevalidationClient } from '../../services/revalidate.js';
import { toAdminPost } from '../../lib/blogMappers.js';
import { handleBlogCoverUpload, handleBlogCoverDelete } from './blogUpload.js';
import {
  handleCreatePost,
  handleUpdatePost,
} from './blogActions.js';
import {
  handlePublishPost,
  handleDeletePost,
} from './blogStatusActions.js';

const AdminBlogQuerySchema = z.strictObject({
  category: BlogCategorySchema.optional(),
  status: PostStatusSchema.optional(),
  search: z.string().trim().max(100).optional(),
});

export function createAdminBlogRouter(
  env: Env,
  revalidationClient: RevalidationClient,
): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/blog' });

  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const lenientLimiter = createLenientAuthRateLimiter({ env });

  const uploadsDir = path.resolve(process.cwd(), env.UPLOADS_DIR || './data/uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  router.use(lenientLimiter);
  router.use(requireAuth);

  // GET / - List all posts
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const queryResult = AdminBlogQuerySchema.safeParse(req.query);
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
      if (queryResult.data.category) filter['category'] = queryResult.data.category;
      if (queryResult.data.status) filter['status'] = queryResult.data.status;
      if (queryResult.data.search) {
        filter['title'] = { $regex: queryResult.data.search, $options: 'i' };
      }

      const posts = await Post.find(filter).sort({ createdAt: -1 });
      res.status(200).json({
        data: posts.map((doc) => toAdminPost(doc)),
        total: posts.length,
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /:id - Single post
  router.get('/:id', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' },
        });
        return;
      }

      const post = await Post.findById(paramResult.data.id);
      if (!post) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Post not found' },
        });
        return;
      }

      res.status(200).json({ data: toAdminPost(post) });
    } catch (err) {
      next(err);
    }
  });

  // POST / - Create post
  router.post('/', requireCsrfToken, (req, res, next) => {
    void handleCreatePost(req, res, next, env);
  });

  // PATCH /:id - Update post
  router.patch('/:id', requireCsrfToken, (req, res, next) => {
    void handleUpdatePost(req, res, next, env, revalidationClient);
  });

  // POST /:id/cover - Multipart upload / replace cover image
  router.post('/:id/cover', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' },
        });
        return;
      }

      const post = await Post.findById(paramResult.data.id);
      if (!post) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Post not found' },
        });
        return;
      }

      await handleBlogCoverUpload(req, res, next, post, uploadsDir, env, revalidationClient);
    } catch (err) {
      next(err);
    }
  });

  // DELETE /:id/cover - Delete cover image
  router.delete('/:id/cover', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' },
        });
        return;
      }

      const post = await Post.findById(paramResult.data.id);
      if (!post) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Post not found' },
        });
        return;
      }

      await handleBlogCoverDelete(req, res, next, post, uploadsDir, env, revalidationClient);
    } catch (err) {
      next(err);
    }
  });

  // POST /:id/publish - Publish post
  router.post('/:id/publish', requireCsrfToken, (req, res, next) => {
    void handlePublishPost(req, res, next, env, revalidationClient, true);
  });

  // POST /:id/unpublish - Unpublish post
  router.post('/:id/unpublish', requireCsrfToken, (req, res, next) => {
    void handlePublishPost(req, res, next, env, revalidationClient, false);
  });

  // DELETE /:id - Delete post
  router.delete('/:id', requireCsrfToken, (req, res, next) => {
    void handleDeletePost(req, res, next, env, uploadsDir, revalidationClient);
  });

  return router;
}
