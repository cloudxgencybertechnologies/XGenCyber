import type { Request, Response, NextFunction } from 'express';
import type { Types } from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import busboy from 'busboy';
import { ErrorCodes } from '@site/shared';
import type { Env } from '../../config/env.js';
import type { PostDocument } from '../../models/Post.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { buildBlogRevalidationPaths, type RevalidationClient } from '../../services/revalidate.js';
import { toAdminPost } from '../../lib/blogMappers.js';
import { validateCoverImageContent, MAX_COVER_SIZE_BYTES } from '../../lib/coverValidation.js';

export async function handleBlogCoverUpload(
  req: Request,
  res: Response,
  next: NextFunction,
  post: PostDocument,
  uploadsDir: string,
  env: Env,
  revalidationClient: RevalidationClient,
): Promise<void> {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
    res.status(415).json({
      error: {
        code: ErrorCodes.UNSUPPORTED_MEDIA_TYPE,
        message: 'Content-Type must be multipart/form-data',
      },
    });
    return;
  }

  const bb = busboy({
    headers: req.headers,
    limits: {
      files: 1,
      fileSize: MAX_COVER_SIZE_BYTES,
    },
  });

  let limitExceeded = false;
  const chunks: Buffer[] = [];
  let originalFilename = '';
  let formAlt = '';

  bb.on('field', (name, val) => {
    if (name === 'alt') {
      formAlt = val.trim();
    }
  });

  bb.on('file', (_fieldname, fileStream, info) => {
    originalFilename = info.filename || 'cover.png';
    fileStream.on('data', (data: Buffer) => {
      chunks.push(data);
    });
    fileStream.on('limit', () => {
      limitExceeded = true;
    });
  });

  bb.on('error', (err) => {
    next(err);
  });

  bb.on('finish', async () => {
    try {
      if (limitExceeded) {
        res.status(413).json({
          error: {
            code: ErrorCodes.PAYLOAD_TOO_LARGE,
            message: 'Cover image exceeds 2 MB limit',
          },
        });
        return;
      }

      if (chunks.length === 0) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'No file was uploaded or file is empty',
          },
        });
        return;
      }

      const alt = (formAlt || String(req.query['alt'] || '')).trim();
      if (!alt || alt.length > 160) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Alt text is required for cover images and must be between 1 and 160 characters',
          },
        });
        return;
      }

      const buffer = Buffer.concat(chunks);
      const validation = validateCoverImageContent(buffer, originalFilename);
      if (!validation.valid || !validation.ext || !validation.mime) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: validation.error || 'Cover image validation failed',
          },
        });
        return;
      }

      const storedUuid = crypto.randomUUID();
      const storedName = `${storedUuid}${validation.ext}`;
      const targetPath = path.join(uploadsDir, storedName);

      await fs.promises.writeFile(targetPath, validation.sanitizedBuffer ?? buffer);

      if (post.coverImage?.storedName) {
        const oldPath = path.join(uploadsDir, post.coverImage.storedName);
        try {
          if (fs.existsSync(oldPath)) {
            await fs.promises.unlink(oldPath);
          }
        } catch {
          // ignore cleanup error
        }
      }

      post.coverImage = {
        storedName,
        ext: validation.ext,
        mime: validation.mime,
        sizeBytes: validation.sizeBytes ?? buffer.length,
        sha256: validation.sha256 ?? '',
        alt,
      };

      await post.save();

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
      await logAuditEvent({
        action: 'post.cover_upload',
        entityType: 'Post',
        entityId: String(post._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [
          { field: 'coverImage.storedName', to: post.coverImage.storedName },
          { field: 'coverImage.alt', to: post.coverImage.alt },
        ],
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
  });

  req.pipe(bb);
}

export async function handleBlogCoverDelete(
  req: Request,
  res: Response,
  next: NextFunction,
  post: PostDocument,
  uploadsDir: string,
  env: Env,
  revalidationClient: RevalidationClient,
): Promise<void> {
  try {
    if (post.coverImage?.storedName) {
      const filePath = path.join(uploadsDir, post.coverImage.storedName);
      try {
        if (fs.existsSync(filePath)) {
          await fs.promises.unlink(filePath);
        }
      } catch {
        // ignore cleanup error
      }
    }

    post.coverImage = null;
    await post.save();

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'post.cover_delete',
      entityType: 'Post',
      entityId: String(post._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [{ field: 'coverImage', to: null }],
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

