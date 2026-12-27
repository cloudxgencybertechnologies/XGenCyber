import type { Request, Response, NextFunction } from 'express';
import type { Types } from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import {
  ErrorCodes,
  IdParamSchema,
  hasBracketPlaceholder,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Post } from '../../models/Post.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { buildBlogRevalidationPaths, type RevalidationClient } from '../../services/revalidate.js';
import { toAdminPost } from '../../lib/blogMappers.js';

export async function handlePublishPost(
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

    const post = await Post.findById(paramResult.data.id);
    if (!post) {
      res.status(404).json({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Post not found' },
      });
      return;
    }

    if (publish) {
      if (!post.title.trim() || !post.excerpt.trim() || !post.body.trim()) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Title, excerpt, and body are required before publishing a post',
          },
        });
        return;
      }

      if (
        hasBracketPlaceholder(post.title) ||
        hasBracketPlaceholder(post.excerpt) ||
        hasBracketPlaceholder(post.body)
      ) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Cannot publish post containing bracket placeholders ([COMPANY_NAME], etc.)',
          },
        });
        return;
      }

      if (!post.publishedAt) {
        post.publishedAt = new Date();
      }
      post.status = 'published';
    } else {
      post.status = 'draft';
    }

    await post.save();

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: publish ? 'post.publish' : 'post.unpublish',
      entityType: 'Post',
      entityId: String(post._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [{ field: 'status', to: post.status }],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    void revalidationClient.revalidate(buildBlogRevalidationPaths(post.slug));

    res.status(200).json({ data: toAdminPost(post) });
  } catch (err) {
    next(err);
  }
}

export async function handleDeletePost(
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

    const post = await Post.findById(paramResult.data.id);
    if (!post) {
      res.status(404).json({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Post not found' },
      });
      return;
    }

    const wasPublished = post.status === 'published';
    const oldSlug = post.slug;
    const coverStoredName = post.coverImage?.storedName;

    await Post.findByIdAndDelete(post._id);

    if (coverStoredName) {
      const filePath = path.join(uploadsDir, coverStoredName);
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
      action: 'post.delete',
      entityType: 'Post',
      entityId: String(post._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    if (wasPublished) {
      void revalidationClient.revalidate(buildBlogRevalidationPaths(oldSlug));
    }

    res.status(200).json({ data: { success: true } });
  } catch (err) {
    next(err);
  }
}

