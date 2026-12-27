import type { Request, Response, NextFunction } from 'express';
import type { Types } from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import {
  ErrorCodes,
  IdParamSchema,
  CreateDownloadSchema,
  UpdateDownloadSchema,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Download } from '../../models/Download.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import {
  buildDownloadRevalidationPaths,
  type RevalidationClient,
} from '../../services/revalidate.js';
import { toAdminDownload } from '../../lib/downloadMappers.js';

function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export async function handleCreateDownload(
  req: Request,
  res: Response,
  next: NextFunction,
  env: Env,
): Promise<void> {
  try {
    const bodyResult = CreateDownloadSchema.safeParse(req.body);
    if (!bodyResult.success) {
      res.status(400).json({
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Validation failed',
          details: bodyResult.error.format(),
        },
      });
      return;
    }

    const title = bodyResult.data.title;
    const slug = bodyResult.data.slug || generateSlug(title);

    const existing = await Download.findOne({ slug });
    if (existing) {
      res.status(409).json({
        error: {
          code: ErrorCodes.CONFLICT,
          message: `Download slug "${slug}" already exists`,
        },
      });
      return;
    }

    const created = await Download.create({
      slug,
      title,
      description: bodyResult.data.description,
      category: bodyResult.data.category,
      status: 'draft',
      file: null,
    });

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'download.create',
      entityType: 'Download',
      entityId: String(created._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [
        { field: 'slug', to: created.slug },
        { field: 'title', to: created.title },
        { field: 'category', to: created.category },
        { field: 'status', to: 'draft' },
      ],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    res.status(201).json({ data: toAdminDownload(created) });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateDownload(
  req: Request,
  res: Response,
  next: NextFunction,
  env: Env,
  revalidationClient: RevalidationClient,
): Promise<void> {
  try {
    const paramResult = IdParamSchema.safeParse(req.params);
    if (!paramResult.success) {
      res.status(400).json({
        error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' },
      });
      return;
    }

    const bodyResult = UpdateDownloadSchema.safeParse(req.body);
    if (!bodyResult.success) {
      res.status(400).json({
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Validation failed',
          details: bodyResult.error.format(),
        },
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

    if (bodyResult.data.slug && bodyResult.data.slug !== download.slug) {
      const slugConflict = await Download.findOne({
        slug: bodyResult.data.slug,
        _id: { $ne: download._id },
      });
      if (slugConflict) {
        res.status(409).json({
          error: {
            code: ErrorCodes.CONFLICT,
            message: `Download slug "${bodyResult.data.slug}" already exists`,
          },
        });
        return;
      }
      download.slug = bodyResult.data.slug;
    }

    if (bodyResult.data.title !== undefined) download.title = bodyResult.data.title;
    if (bodyResult.data.description !== undefined) download.description = bodyResult.data.description;
    if (bodyResult.data.category !== undefined) download.category = bodyResult.data.category;

    await download.save();

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'download.update',
      entityType: 'Download',
      entityId: String(download._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [{ field: 'metadata_updated' }],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    if (download.status === 'published') {
      void revalidationClient.revalidate(buildDownloadRevalidationPaths());
    }

    res.status(200).json({ data: toAdminDownload(download) });
  } catch (err) {
    next(err);
  }
}

export async function handlePublishDownload(
  req: Request,
  res: Response,
  next: NextFunction,
  env: Env,
  revalidationClient: RevalidationClient,
  publish: boolean,
): Promise<void> {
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

    if (publish && (!download.file || !download.file.storedName)) {
      res.status(400).json({
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'A download can only be published if it has a file',
        },
      });
      return;
    }

    const previousStatus = download.status;
    download.status = publish ? 'published' : 'draft';
    await download.save();

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: publish ? 'download.publish' : 'download.unpublish',
      entityType: 'Download',
      entityId: String(download._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [{ field: 'status', from: previousStatus, to: download.status }],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    void revalidationClient.revalidate(buildDownloadRevalidationPaths());

    res.status(200).json({ data: toAdminDownload(download) });
  } catch (err) {
    next(err);
  }
}

export async function handleDeleteDownload(
  req: Request,
  res: Response,
  next: NextFunction,
  env: Env,
  uploadsDir: string,
  revalidationClient: RevalidationClient,
): Promise<void> {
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

    const wasPublished = download.status === 'published';
    const storedName = download.file?.storedName;

    await Download.findByIdAndDelete(download._id);

    if (storedName) {
      const filePath = path.join(uploadsDir, storedName);
      try {
        if (fs.existsSync(filePath)) {
          await fs.promises.unlink(filePath);
        }
      } catch {
        // ignore cleanup error
      }
    }

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'download.delete',
      entityType: 'Download',
      entityId: String(download._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    if (wasPublished) {
      void revalidationClient.revalidate(buildDownloadRevalidationPaths());
    }

    res.status(200).json({ data: { success: true } });
  } catch (err) {
    next(err);
  }
}

