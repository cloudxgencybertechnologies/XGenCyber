import type { Request, Response, NextFunction } from 'express';
import type { Types } from 'mongoose';
import {
  ErrorCodes,
  IdParamSchema,
  hasBracketPlaceholder,
  validateSourceUrl,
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

export async function handlePublishNewsItem(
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

    const item = await NewsItem.findById(paramResult.data.id);
    if (!item) {
      res.status(404).json({
        error: { code: ErrorCodes.NOT_FOUND, message: 'News item not found' },
      });
      return;
    }

    if (publish) {
      if (
        !item.title.trim() ||
        !item.summary.trim() ||
        !item.sourceName.trim() ||
        !item.sourceUrl.trim()
      ) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Title, summary, source name, and source URL are required before publishing',
          },
        });
        return;
      }

      if (
        hasBracketPlaceholder(item.title) ||
        hasBracketPlaceholder(item.summary) ||
        hasBracketPlaceholder(item.sourceName)
      ) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Cannot publish item containing bracket placeholders ([COMPANY_NAME], etc.)',
          },
        });
        return;
      }

      const urlValidation = validateSourceUrl(item.sourceUrl);
      if (!urlValidation.valid) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: `Invalid source URL: ${urlValidation.error || 'invalid URL'}`,
          },
        });
        return;
      }

      if (!item.publishedAt) {
        item.publishedAt = new Date();
      }
      item.status = 'published';
    } else {
      item.status = 'draft';
    }

    await item.save();

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: publish ? 'newsroom.publish' : 'newsroom.unpublish',
      entityType: 'NewsItem',
      entityId: String(item._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [{ field: 'status', to: item.status }],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    void revalidationClient.revalidate(buildNewsroomRevalidationPaths());

    res.status(200).json({ data: toAdminNewsItem(item) });
  } catch (err) {
    next(err);
  }
}
