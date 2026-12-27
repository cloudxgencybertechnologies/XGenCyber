import { Router, type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  ErrorCodes,
  IdParamSchema,
  DownloadCategorySchema,
  DownloadStatusSchema,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Download } from '../../models/Download.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';
import type { RevalidationClient } from '../../services/revalidate.js';
import { toAdminDownload } from '../../lib/downloadMappers.js';
import { handleDownloadFileUpload } from './downloadUpload.js';
import {
  handleCreateDownload,
  handleUpdateDownload,
  handlePublishDownload,
  handleDeleteDownload,
} from './downloadActions.js';

const AdminDownloadQuerySchema = z.strictObject({
  category: DownloadCategorySchema.optional(),
  status: DownloadStatusSchema.optional(),
});

export function createAdminDownloadsRouter(
  env: Env,
  revalidationClient: RevalidationClient,
): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/downloads' });

  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const lenientLimiter = createLenientAuthRateLimiter({ env });

  const uploadsDir = path.resolve(process.cwd(), env.UPLOADS_DIR || './data/uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  router.use(lenientLimiter);
  router.use(requireAuth);

  // GET / - List all downloads
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const queryResult = AdminDownloadQuerySchema.safeParse(req.query);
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

      const downloads = await Download.find(filter).sort({ createdAt: -1 });
      res.status(200).json({
        data: downloads.map((doc) => toAdminDownload(doc)),
        total: downloads.length,
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /:id - Single download
  router.get('/:id', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' },
        });
        return;
      }

      const download = await Download.findById(paramResult.data.id);
      if (!download) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Download not found' },
        });
        return;
      }

      res.status(200).json({ data: toAdminDownload(download) });
    } catch (err) {
      next(err);
    }
  });

  // POST / - Create download (draft)
  router.post('/', requireCsrfToken, (req, res, next) => {
    void handleCreateDownload(req, res, next, env);
  });

  // PATCH /:id - Update metadata
  router.patch('/:id', requireCsrfToken, (req, res, next) => {
    void handleUpdateDownload(req, res, next, env, revalidationClient);
  });

  // POST /:id/file - Multipart upload / replace file
  router.post('/:id/file', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' },
        });
        return;
      }

      const download = await Download.findById(paramResult.data.id);
      if (!download) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Download not found' },
        });
        return;
      }

      await handleDownloadFileUpload(req, res, next, download, uploadsDir, env, revalidationClient);
    } catch (err) {
      next(err);
    }
  });

  // POST /:id/publish - Publish download
  router.post('/:id/publish', requireCsrfToken, (req, res, next) => {
    void handlePublishDownload(req, res, next, env, revalidationClient, true);
  });

  // POST /:id/unpublish - Unpublish download
  router.post('/:id/unpublish', requireCsrfToken, (req, res, next) => {
    void handlePublishDownload(req, res, next, env, revalidationClient, false);
  });

  // DELETE /:id - Delete download and remove file from disk
  router.delete('/:id', requireCsrfToken, (req, res, next) => {
    void handleDeleteDownload(req, res, next, env, uploadsDir, revalidationClient);
  });

  return router;
}
