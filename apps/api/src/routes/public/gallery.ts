import { Router, type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  ErrorCodes,
  IdParamSchema,
  GalleryQuerySchema,
  GalleryImageMimeMap,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { GalleryItem } from '../../models/GalleryItem.js';
import { toPublicGalleryItem } from '../../lib/galleryMappers.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';

export function createPublicGalleryRouter(env: Env): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/public/gallery' });

  const uploadsDir = path.resolve(process.cwd(), env.UPLOADS_DIR || './data/uploads');

  const publicLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    limit: 120,
  });
  router.use(publicLimiter);

  // GET / - List published gallery items with pagination and category filter
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const qRes = GalleryQuerySchema.safeParse(req.query);
      if (!qRes.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid query parameters',
            details: qRes.error.format(),
          },
        });
        return;
      }

      const { page, category } = qRes.data;
      const limit = 12;
      const skip = (page - 1) * limit;

      const filter: Record<string, unknown> = { status: 'published' };
      if (category) filter['category'] = category;

      const [total, docs, publishedCategories] = await Promise.all([
        GalleryItem.countDocuments(filter),
        GalleryItem.find(filter)
          .sort({ sortOrder: 1, itemDate: -1, createdAt: -1 })
          .skip(skip)
          .limit(limit),
        GalleryItem.distinct('category', { status: 'published' }),
      ]);

      const totalPages = Math.max(1, Math.ceil(total / limit));

      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.status(200).json({
        data: docs.map(toPublicGalleryItem),
        pagination: {
          page,
          limit,
          total,
          totalPages,
        },
        categories: publishedCategories,
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /:id/image - Serve gallery item image
  router.get('/:id/image', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const pRes = IdParamSchema.safeParse(req.params);
      if (!pRes.success) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Gallery item not found' },
        });
        return;
      }

      const item = await GalleryItem.findOne({
        _id: pRes.data.id,
        status: 'published',
      });

      if (!item || !item.image?.storedName) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Gallery image not found' },
        });
        return;
      }

      const filePath = path.join(uploadsDir, item.image.storedName);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Image file not found on disk' },
        });
        return;
      }

      const mimeType = item.image.mime || GalleryImageMimeMap[item.image.ext] || 'image/jpeg';
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', item.image.sizeBytes);
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'inline');

      const stream = fs.createReadStream(filePath);
      stream.on('error', (err) => {
        next(err);
      });
      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

