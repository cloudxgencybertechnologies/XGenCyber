import type { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { Types } from 'mongoose';
import { ErrorCodes, IdParamSchema, validateGalleryPublishReadiness } from '@site/shared';
import type { Env } from '../../config/env.js';
import { GalleryItem } from '../../models/GalleryItem.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { buildGalleryRevalidationPaths, type RevalidationClient } from '../../services/revalidate.js';
import { toAdminGalleryItem } from '../../lib/galleryMappers.js';

export async function handlePublishGalleryItem(
  req: Request,
  res: Response,
  next: NextFunction,
  env: Env,
  revalidationClient: RevalidationClient,
): Promise<void> {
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
    const readiness = validateGalleryPublishReadiness(item);
    if (!readiness.ready) {
      res.status(400).json({
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: readiness.errors.join(' '),
          details: readiness.errors,
        },
      });
      return;
    }
    item.status = 'published';
    item.publishedAt = new Date();
    await item.save();

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'gallery.publish',
      entityType: 'GalleryItem',
      entityId: String(item._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [{ field: 'status', from: 'draft', to: 'published' }],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    void revalidationClient.revalidate(buildGalleryRevalidationPaths());
    res.status(200).json({ data: toAdminGalleryItem(item) });
  } catch (err) {
    next(err);
  }
}

export async function handleUnpublishGalleryItem(
  req: Request,
  res: Response,
  next: NextFunction,
  env: Env,
  revalidationClient: RevalidationClient,
): Promise<void> {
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
    item.status = 'draft';
    await item.save();

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'gallery.unpublish',
      entityType: 'GalleryItem',
      entityId: String(item._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [{ field: 'status', from: 'published', to: 'draft' }],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    void revalidationClient.revalidate(buildGalleryRevalidationPaths());
    res.status(200).json({ data: toAdminGalleryItem(item) });
  } catch (err) {
    next(err);
  }
}

export async function handleDeleteGalleryItem(
  req: Request,
  res: Response,
  next: NextFunction,
  uploadsDir: string,
  env: Env,
  revalidationClient: RevalidationClient,
): Promise<void> {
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
    if (item.image?.storedName) {
      const fp = path.join(uploadsDir, item.image.storedName);
      try {
        if (fs.existsSync(fp)) await fs.promises.unlink(fp);
      } catch {
        // ignore unlink error
      }
    }
    const wasPublished = item.status === 'published';
    await GalleryItem.findByIdAndDelete(item._id);

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'gallery.delete',
      entityType: 'GalleryItem',
      entityId: String(item._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [{ field: '_id', from: String(item._id), to: null }],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    if (wasPublished) {
      void revalidationClient.revalidate(buildGalleryRevalidationPaths());
    }
    res.status(200).json({ data: { success: true } });
  } catch (err) {
    next(err);
  }
}

