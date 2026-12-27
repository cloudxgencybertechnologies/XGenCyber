import { Router, type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { Types } from 'mongoose';
import {
  ErrorCodes,
  IdParamSchema,
  GalleryCategorySchema,
  GalleryStatusSchema,
  CreateGalleryItemSchema,
  UpdateGalleryItemSchema,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { GalleryItem } from '../../models/GalleryItem.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { buildGalleryRevalidationPaths, type RevalidationClient } from '../../services/revalidate.js';
import { toAdminGalleryItem } from '../../lib/galleryMappers.js';
import { handleGalleryImageUpload, handleGalleryImageDelete } from './galleryUpload.js';
import {
  handlePublishGalleryItem,
  handleUnpublishGalleryItem,
  handleDeleteGalleryItem,
} from './galleryStatusActions.js';

const AdminGalleryQuerySchema = z.strictObject({
  status: GalleryStatusSchema.optional(),
  category: GalleryCategorySchema.optional(),
  search: z.string().trim().max(100).optional(),
});

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function createAdminGalleryRouter(env: Env, revalidationClient: RevalidationClient): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/gallery' });

  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const lenientLimiter = createLenientAuthRateLimiter({ env });
  const uploadsDir = path.resolve(process.cwd(), env.UPLOADS_DIR || './data/uploads');
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

  router.use(requireAuth);
  router.use(lenientLimiter);

  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const qRes = AdminGalleryQuerySchema.safeParse(req.query);
      if (!qRes.success) {
        res.status(400).json({ error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid query parameters' } });
        return;
      }
      const filter: Record<string, unknown> = {};
      if (qRes.data.status) filter['status'] = qRes.data.status;
      if (qRes.data.category) filter['category'] = qRes.data.category;
      if (qRes.data.search) {
        const safe = escapeRegex(qRes.data.search);
        filter['$or'] = [
          { title: { $regex: safe, $options: 'i' } },
          { caption: { $regex: safe, $options: 'i' } },
          { altText: { $regex: safe, $options: 'i' } },
        ];
      }
      const items = await GalleryItem.find(filter).sort({ sortOrder: 1, itemDate: -1, createdAt: -1 });
      res.status(200).json({ data: items.map(toAdminGalleryItem), total: items.length });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const pRes = IdParamSchema.safeParse(req.params);
      if (!pRes.success) {
        res.status(400).json({ error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' } });
        return;
      }
      const item = await GalleryItem.findById(pRes.data.id);
      if (!item) {
        res.status(404).json({ error: { code: ErrorCodes.NOT_FOUND, message: 'Gallery item not found' } });
        return;
      }
      res.status(200).json({ data: toAdminGalleryItem(item) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const bRes = CreateGalleryItemSchema.safeParse(req.body);
      if (!bRes.success) {
        res.status(400).json({ error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid payload', details: bRes.error.format() } });
        return;
      }
      const item = new GalleryItem({ ...bRes.data, status: 'draft' });
      await item.save();

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
      await logAuditEvent({
        action: 'gallery.create',
        entityType: 'GalleryItem',
        entityId: String(item._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [{ field: 'title', to: item.title }],
        ipHash,
        userAgent: req.get('user-agent'),
      });
      res.status(201).json({ data: toAdminGalleryItem(item) });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const pRes = IdParamSchema.safeParse(req.params);
      if (!pRes.success) {
        res.status(400).json({ error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' } });
        return;
      }
      const bRes = UpdateGalleryItemSchema.safeParse(req.body);
      if (!bRes.success) {
        res.status(400).json({ error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid payload', details: bRes.error.format() } });
        return;
      }
      const item = await GalleryItem.findById(pRes.data.id);
      if (!item) {
        res.status(404).json({ error: { code: ErrorCodes.NOT_FOUND, message: 'Gallery item not found' } });
        return;
      }

      Object.assign(item, bRes.data);
      if (bRes.data.altText && item.image) {
        item.image.alt = bRes.data.altText;
      }

      await item.save();

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
      await logAuditEvent({
        action: 'gallery.update',
        entityType: 'GalleryItem',
        entityId: String(item._id),
        actor: req.user!._id as Types.ObjectId,
        changes: Object.keys(bRes.data).map((k) => ({ field: k, to: (item as unknown as Record<string, unknown>)[k] })),
        ipHash,
        userAgent: req.get('user-agent'),
      });

      if (item.status === 'published') {
        void revalidationClient.revalidate(buildGalleryRevalidationPaths());
      }
      res.status(200).json({ data: toAdminGalleryItem(item) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/image', requireCsrfToken, (req: Request, res: Response, next: NextFunction) => {
    const pRes = IdParamSchema.safeParse(req.params);
    if (!pRes.success) {
      res.status(400).json({ error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' } });
      return;
    }
    GalleryItem.findById(pRes.data.id).then((item) => {
      if (!item) {
        res.status(404).json({ error: { code: ErrorCodes.NOT_FOUND, message: 'Gallery item not found' } });
        return;
      }
      handleGalleryImageUpload(req, res, next, item, uploadsDir, env, revalidationClient);
    }).catch(next);
  });

  router.delete('/:id/image', requireCsrfToken, (req: Request, res: Response, next: NextFunction) => {
    const pRes = IdParamSchema.safeParse(req.params);
    if (!pRes.success) {
      res.status(400).json({ error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' } });
      return;
    }
    GalleryItem.findById(pRes.data.id).then((item) => {
      if (!item) {
        res.status(404).json({ error: { code: ErrorCodes.NOT_FOUND, message: 'Gallery item not found' } });
        return;
      }
      handleGalleryImageDelete(req, res, next, item, uploadsDir, env, revalidationClient);
    }).catch(next);
  });

  router.post('/:id/publish', requireCsrfToken, (req: Request, res: Response, next: NextFunction) => {
    handlePublishGalleryItem(req, res, next, env, revalidationClient);
  });

  router.post('/:id/unpublish', requireCsrfToken, (req: Request, res: Response, next: NextFunction) => {
    handleUnpublishGalleryItem(req, res, next, env, revalidationClient);
  });

  router.delete('/:id', requireCsrfToken, (req: Request, res: Response, next: NextFunction) => {
    handleDeleteGalleryItem(req, res, next, uploadsDir, env, revalidationClient);
  });

  return router;
}
