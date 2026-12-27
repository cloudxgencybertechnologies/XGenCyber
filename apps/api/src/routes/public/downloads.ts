import { Router, type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { ErrorCodes, SlugSchema } from '@site/shared';
import type { Env } from '../../config/env.js';
import { Download } from '../../models/Download.js';
import { toPublicDownload } from '../../lib/downloadMappers.js';
import { EXTENSION_MIME_MAP } from '../../lib/fileValidation.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';

export function createPublicDownloadsRouter(env: Env): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/public/downloads' });

  const uploadsDir = path.resolve(process.cwd(), env.UPLOADS_DIR || './data/uploads');

  // Rate limiter for public downloads
  const publicLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    limit: 120,
  });
  router.use(publicLimiter);

  // GET / - List all published downloads
  router.get('/', async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const downloads = await Download.find({
        status: 'published',
      }).sort({ createdAt: -1 });

      const filtered = downloads.filter((d) => d.file && d.file.storedName);

      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.status(200).json({
        data: filtered.map((doc) => toPublicDownload(doc)),
      });
    } catch (err) {
      next(err);
    }
  });

  // GET /:slug/file - Serve file attachment for published download
  router.get('/:slug/file', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const slugResult = SlugSchema.safeParse(req.params['slug']);
      if (!slugResult.success) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Download not found' },
        });
        return;
      }

      const download = await Download.findOne({
        slug: slugResult.data,
        status: 'published',
      });

      if (!download || !download.file || !download.file.storedName) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Download not found' },
        });
        return;
      }

      const storedName = download.file.storedName;
      if (path.basename(storedName) !== storedName) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Invalid file reference' },
        });
        return;
      }

      const filePath = path.join(uploadsDir, storedName);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({
          error: { code: ErrorCodes.NOT_FOUND, message: 'Download file not found on disk' },
        });
        return;
      }

      const mime = EXTENSION_MIME_MAP[download.file.ext] || 'application/octet-stream';
      const originalName = download.file.originalName.replace(/["\r\n]/g, '_');

      res.setHeader('Content-Type', mime);
      res.setHeader('Content-Disposition', `attachment; filename="${originalName}"`);
      res.setHeader('Content-Length', download.file.sizeBytes);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');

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
