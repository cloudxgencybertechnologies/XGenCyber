import type { Request, Response, NextFunction } from 'express';
import mongoose, { type Types } from 'mongoose';
import {
  ErrorCodes,
  IdParamSchema,
  CreateNewsItemSchema,
  UpdateNewsItemSchema,
  generateNewsSlug,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { NewsItem } from '../../models/NewsItem.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import {
  buildNewsroomRevalidationPaths,
  type RevalidationClient,
} from '../../services/revalidate.js';
import { toAdminNewsItem } from '../../lib/newsroomMappers.js';

export async function handleCreateNewsItem(
  req: Request,
  res: Response,
  next: NextFunction,
  env: Env,
  revalidationClient: RevalidationClient,
): Promise<void> {
  try {
    const bodyResult = CreateNewsItemSchema.safeParse(req.body);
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

    const { title, summary, category, severity, sourceName, sourceUrl, itemDate, status } =
      bodyResult.data;

    // Duplicate sourceUrl check across all existing news items
    const existingSource = await NewsItem.findOne({ sourceUrl });
    if (existingSource) {
      res.status(409).json({
        error: {
          code: ErrorCodes.CONFLICT,
          message: 'An item with this source URL already exists.',
        },
      });
      return;
    }

    // Generate unique slug
    let slug = generateNewsSlug(title);
    let attempts = 0;
    while (await NewsItem.findOne({ slug })) {
      attempts++;
      slug = generateNewsSlug(title);
      if (attempts > 10) break;
    }

    const isPublished = status === 'published';
    const publishedAt = isPublished ? new Date() : null;

    const created = await NewsItem.create({
      slug,
      title,
      summary,
      category,
      severity: severity || null,
      sourceName,
      sourceUrl,
      itemDate,
      status: status || 'draft',
      publishedAt,
    });

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'newsroom.create',
      entityType: 'NewsItem',
      entityId: String(created._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [
        { field: 'slug', to: created.slug },
        { field: 'title', to: created.title },
        { field: 'category', to: created.category },
        { field: 'status', to: created.status },
      ],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    if (isPublished) {
      void revalidationClient.revalidate(buildNewsroomRevalidationPaths());
    }

    res.status(201).json({ data: toAdminNewsItem(created) });
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code: number }).code === 11000) {
      res.status(409).json({
        error: {
          code: ErrorCodes.CONFLICT,
          message: 'An item with this source URL already exists.',
        },
      });
      return;
    }
    next(err);
  }
}

export async function handleUpdateNewsItem(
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

    const bodyResult = UpdateNewsItemSchema.safeParse(req.body);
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

    const item = await NewsItem.findById(paramResult.data.id);
    if (!item) {
      res.status(404).json({
        error: { code: ErrorCodes.NOT_FOUND, message: 'News item not found' },
      });
      return;
    }

    if (bodyResult.data.sourceUrl && bodyResult.data.sourceUrl !== item.sourceUrl) {
      const existingSource = await NewsItem.findOne({
        _id: mongoose.trusted({ $ne: item._id }),
        sourceUrl: bodyResult.data.sourceUrl,
      });
      if (existingSource) {
        res.status(409).json({
          error: {
            code: ErrorCodes.CONFLICT,
            message: 'An item with this source URL already exists.',
          },
        });
        return;
      }
      item.sourceUrl = bodyResult.data.sourceUrl;
    }

    if (bodyResult.data.title !== undefined) item.title = bodyResult.data.title;
    if (bodyResult.data.summary !== undefined) item.summary = bodyResult.data.summary;
    if (bodyResult.data.category !== undefined) item.category = bodyResult.data.category;
    if (bodyResult.data.severity !== undefined) item.severity = bodyResult.data.severity || null;
    if (bodyResult.data.sourceName !== undefined) item.sourceName = bodyResult.data.sourceName;
    if (bodyResult.data.itemDate !== undefined) item.itemDate = bodyResult.data.itemDate;

    await item.save();

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'newsroom.update',
      entityType: 'NewsItem',
      entityId: String(item._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [{ field: 'updated', to: 'fields' }],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    if (item.status === 'published') {
      void revalidationClient.revalidate(buildNewsroomRevalidationPaths());
    }

    res.status(200).json({ data: toAdminNewsItem(item) });
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code: number }).code === 11000) {
      res.status(409).json({
        error: {
          code: ErrorCodes.CONFLICT,
          message: 'An item with this source URL already exists.',
        },
      });
      return;
    }
    next(err);
  }
}
