import type { Request, Response, NextFunction } from 'express';
import type { Types } from 'mongoose';
import {
  ErrorCodes,
  IdParamSchema,
  CreatePostSchema,
  UpdatePostSchema,
  hasBracketPlaceholder,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Post } from '../../models/Post.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { buildBlogRevalidationPaths, type RevalidationClient } from '../../services/revalidate.js';
import { toAdminPost } from '../../lib/blogMappers.js';

function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
}

export async function handleCreatePost(
  req: Request,
  res: Response,
  next: NextFunction,
  env: Env,
): Promise<void> {
  try {
    const bodyResult = CreatePostSchema.safeParse(req.body);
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

    const existing = await Post.findOne({ slug });
    if (existing) {
      res.status(409).json({
        error: {
          code: ErrorCodes.CONFLICT,
          message: `Post slug "${slug}" already exists`,
        },
      });
      return;
    }

    const authorName = bodyResult.data.authorName || req.user?.name || 'Admin';

    const created = await Post.create({
      slug,
      title,
      excerpt: bodyResult.data.excerpt,
      body: bodyResult.data.body,
      category: bodyResult.data.category,
      tags: bodyResult.data.tags || [],
      authorName,
      status: 'draft',
      publishedAt: null,
      coverImage: null,
    });

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'post.create',
      entityType: 'Post',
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

    res.status(201).json({ data: toAdminPost(created) });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdatePost(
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

    const bodyResult = UpdatePostSchema.safeParse(req.body);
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

    const post = await Post.findById(paramResult.data.id);
    if (!post) {
      res.status(404).json({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Post not found' },
      });
      return;
    }

    // Slug is immutable once post is published
    if (bodyResult.data.slug && bodyResult.data.slug !== post.slug) {
      if (post.status === 'published' || post.publishedAt) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Slug is immutable after first publish to preserve inbound URLs',
          },
        });
        return;
      }

      const slugConflict = await Post.findOne({
        slug: bodyResult.data.slug,
        _id: { $ne: post._id },
      });
      if (slugConflict) {
        res.status(409).json({
          error: {
            code: ErrorCodes.CONFLICT,
            message: `Post slug "${bodyResult.data.slug}" already exists`,
          },
        });
        return;
      }
      post.slug = bodyResult.data.slug;
    }

    if (bodyResult.data.title !== undefined) post.title = bodyResult.data.title;
    if (bodyResult.data.excerpt !== undefined) post.excerpt = bodyResult.data.excerpt;
    if (bodyResult.data.body !== undefined) post.body = bodyResult.data.body;
    if (bodyResult.data.category !== undefined) post.category = bodyResult.data.category;
    if (bodyResult.data.tags !== undefined) post.tags = bodyResult.data.tags;
    if (bodyResult.data.authorName !== undefined) post.authorName = bodyResult.data.authorName;

    // Bracket placeholder check if currently published
    if (post.status === 'published') {
      if (
        hasBracketPlaceholder(post.title) ||
        hasBracketPlaceholder(post.excerpt) ||
        hasBracketPlaceholder(post.body)
      ) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Published posts cannot contain bracket placeholders ([COMPANY_NAME], etc.)',
          },
        });
        return;
      }
    }

    await post.save();

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'post.update',
      entityType: 'Post',
      entityId: String(post._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [{ field: 'metadata_updated' }],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    if (post.status === 'published') {
      void revalidationClient.revalidate(buildBlogRevalidationPaths(post.slug));
    }

    res.status(200).json({ data: toAdminPost(post) });
  } catch (err) {
    next(err);
  }
}
