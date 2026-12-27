import type { Request, Response, NextFunction } from 'express';
import type { Types } from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import busboy from 'busboy';
import { ErrorCodes } from '@site/shared';
import type { Env } from '../../config/env.js';
import type { GalleryItemDocument } from '../../models/GalleryItem.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { buildGalleryRevalidationPaths, type RevalidationClient } from '../../services/revalidate.js';
import { toAdminGalleryItem } from '../../lib/galleryMappers.js';
import {
  processGalleryImage,
  MAX_GALLERY_IMAGE_SIZE,
  GalleryImageError,
} from '../../lib/galleryImage.js';

export async function handleGalleryImageUpload(
  req: Request,
  res: Response,
  next: NextFunction,
  item: GalleryItemDocument,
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
      fileSize: MAX_GALLERY_IMAGE_SIZE,
    },
  });

  let limitExceeded = false;
  const chunks: Buffer[] = [];
  let originalFilename = '';
  let formAlt = '';

  bb.on('field', (name, val) => {
    if (name === 'alt' || name === 'altText') {
      formAlt = val.trim();
    }
  });

  bb.on('file', (_fieldname, fileStream, info) => {
    originalFilename = info.filename || 'image.png';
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
            message: 'Image exceeds 2 MB limit',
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

      const rawBuffer = Buffer.concat(chunks);
      let processed;
      try {
        processed = processGalleryImage(rawBuffer, originalFilename);
      } catch (err) {
        if (err instanceof GalleryImageError) {
          res.status(err.status).json({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: err.message,
            },
          });
          return;
        }
        throw err;
      }

      const alt = (formAlt || item.altText || item.title || '').trim();
      const storedUuid = crypto.randomUUID();
      const storedName = `${storedUuid}${processed.ext}`;
      const targetPath = path.join(uploadsDir, storedName);

      await fs.promises.writeFile(targetPath, processed.strippedBuffer);

      if (item.image?.storedName) {
        const oldPath = path.join(uploadsDir, item.image.storedName);
        try {
          if (fs.existsSync(oldPath)) {
            await fs.promises.unlink(oldPath);
          }
        } catch {
          // ignore cleanup error
        }
      }

      item.image = {
        storedName,
        ext: processed.ext,
        mime: processed.mime,
        sizeBytes: processed.sizeBytes,
        sha256: processed.sha256,
        width: processed.width,
        height: processed.height,
        alt: alt || item.title,
      };
      if (alt && (!item.altText || formAlt)) {
        item.altText = alt;
      }

      await item.save();

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
      await logAuditEvent({
        action: 'gallery.image_upload',
        entityType: 'GalleryItem',
        entityId: String(item._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [
          { field: 'image.storedName', to: item.image.storedName },
          { field: 'image.sha256', to: item.image.sha256 },
        ],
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

  req.pipe(bb);
}

export async function handleGalleryImageDelete(
  req: Request,
  res: Response,
  next: NextFunction,
  item: GalleryItemDocument,
  uploadsDir: string,
  env: Env,
  revalidationClient: RevalidationClient,
): Promise<void> {
  try {
    if (!item.image?.storedName) {
      res.status(404).json({
        error: {
          code: ErrorCodes.NOT_FOUND,
          message: 'No image attached to this gallery item',
        },
      });
      return;
    }

    const filePath = path.join(uploadsDir, item.image.storedName);
    try {
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath);
      }
    } catch {
      // ignore unlink error
    }

    const previousStoredName = item.image.storedName;
    item.image = null;
    // An item cannot remain published without an image
    const wasPublished = item.status === 'published';
    if (wasPublished) {
      item.status = 'draft';
    }

    await item.save();

    const rawIp = getClientIp(req);
    const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
    await logAuditEvent({
      action: 'gallery.image_delete',
      entityType: 'GalleryItem',
      entityId: String(item._id),
      actor: req.user!._id as Types.ObjectId,
      changes: [{ field: 'image.storedName', from: previousStoredName, to: null }],
      ipHash,
      userAgent: req.get('user-agent'),
    });

    if (wasPublished) {
      void revalidationClient.revalidate(buildGalleryRevalidationPaths());
    }

    res.status(200).json({ data: toAdminGalleryItem(item) });
  } catch (err) {
    next(err);
  }
}

