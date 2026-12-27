import { Router, type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  ErrorCodes,
  PostSlugSchema,
  PublicBlogQuerySchema,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Post } from '../../models/Post.js';
import { toPublicPostCard, toPublicPostDetail } from '../../lib/blogMappers.js';
import { COVER_MIME_MAP } from '../../lib/coverValidation.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';

export function createPublicBlogRouter(env: Env): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/public/blog' });

  const uploadsDir = path.resolve(process.cwd(), env.UPLOADS_DIR || './data/uploads');

  const publicLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    limit: 120,
  });
  router.use(publicLimiter);

  // GET / - List all published posts
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsedQuery = PublicBlogQuerySchema.safeParse(req.query);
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

      const { page = 1, category, tag } = parsedQuery.data;
      const limit = 10;
      const skip = (page - 1) * limit;

      const filter: Record<string, unknown> = {
        status: 'published',
      };
      if (category) filter['category'] = category;
      if (tag) filter['tags'] = tag;

      const [total, docs] = await Promise.all([
        Post.countDocuments(filter),
        Post.find(filter)
          .sort({ publishedAt: -1, createdAt: -1 })
          .skip(skip)
          .limit(limit),
      ]);

      const totalPages = Math.max(1, Math.ceil(total / limit));

      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.status(200).json({
        data: docs.map((doc) => toPublicPostCard(doc)),
        total,
        page,
        totalPages,
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /:slug/cover - Serve cover image for published post
  router.get('/:slug/cover', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const slugResult = PostSlugSchema.safeParse(req.params['slug']);
      if (!slugResult.success) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Post not found' },
        });
        return;
      }

      const post = await Post.findOne({
        slug: slugResult.data,
        status: 'published',
      });

      if (!post || !post.coverImage || !post.coverImage.storedName) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Cover image not found' },
        });
        return;
      }

      const storedName = post.coverImage.storedName;
      if (path.basename(storedName) !== storedName) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Invalid cover image reference' },
        });
        return;
      }

      const filePath = path.join(uploadsDir, storedName);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Cover image file not found on disk' },
        });
        return;
      }

      const mime = COVER_MIME_MAP[post.coverImage.ext] || 'image/png';

      res.setHeader('Content-Type', mime);
      res.setHeader('Content-Length', post.coverImage.sizeBytes);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');

      const stream = fs.createReadStream(filePath);
      stream.on('error', (err) => {
        next(err);
      });
      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  });

  // GET /:slug - Single published post detail
  router.get('/:slug', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const slugResult = PostSlugSchema.safeParse(req.params['slug']);
      if (!slugResult.success) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Post not found' },
        });
        return;
      }

      const post = await Post.findOne({
        slug: slugResult.data,
        status: 'published',
      });

      if (!post) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Post not found' },
        });
        return;
      }

      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.status(200).json({ data: toPublicPostDetail(post) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

