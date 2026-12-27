import type { Request, Response, NextFunction } from 'express';
import type { Types } from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import busboy from 'busboy';
import { ErrorCodes } from '@site/shared';
import type { Env } from '../../config/env.js';
import type { DownloadDocument } from '../../models/Download.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import {
  buildDownloadRevalidationPaths,
  type RevalidationClient,
} from '../../services/revalidate.js';
import { toAdminDownload } from '../../lib/downloadMappers.js';
import {
  validateFileContent,
  sanitizeFilename,
  MAX_FILE_SIZE_BYTES,
} from '../../lib/fileValidation.js';

export async function handleDownloadFileUpload(
  req: Request,
  res: Response,
  next: NextFunction,
  download: DownloadDocument,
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
      fileSize: MAX_FILE_SIZE_BYTES,
    },
  });

  let limitExceeded = false;
  const chunks: Buffer[] = [];
  let originalFilename = '';

  bb.on('file', (_fieldname, fileStream, info) => {
    originalFilename = info.filename || 'download.bin';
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
            message: 'Uploaded file exceeds 10 MB limit',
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

      const buffer = Buffer.concat(chunks);
      const validation = validateFileContent(buffer, originalFilename);
      if (!validation.valid || !validation.ext || !validation.mime) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: validation.error || 'File content validation failed',
          },
        });
        return;
      }

      const storedUuid = crypto.randomUUID();
      const storedName = `${storedUuid}${validation.ext}`;
      const targetPath = path.join(uploadsDir, storedName);

      // Write file to disk
      await fs.promises.writeFile(targetPath, buffer);

      // Delete old file if present (prevent orphan files)
      if (download.file?.storedName) {
        const oldPath = path.join(uploadsDir, download.file.storedName);
        try {
          if (fs.existsSync(oldPath)) {
            await fs.promises.unlink(oldPath);
          }
        } catch {
          // ignore cleanup error
        }
      }

      download.file = {
        storedName,
        originalName: sanitizeFilename(originalFilename, download.slug),
        ext: validation.ext,
        mime: validation.mime,
        sizeBytes: validation.sizeBytes ?? buffer.length,
        sha256: validation.sha256 ?? '',
      };

      await download.save();

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
      await logAuditEvent({
        action: 'download.file_upload',
        entityType: 'Download',
        entityId: String(download._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [
          { field: 'originalName', to: download.file.originalName },
          { field: 'sizeBytes', to: download.file.sizeBytes },
        ],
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
  });

  req.pipe(bb);
}

