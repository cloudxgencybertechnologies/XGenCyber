import type { Request, Response, NextFunction } from 'express';
import { ErrorCodes } from '@site/shared';

const writeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function enforceJsonContentType(req: Request, res: Response, next: NextFunction): void {
  if (!writeMethods.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const contentLength = req.headers['content-length'];
  const transferEncoding = req.headers['transfer-encoding'];
  const hasBody = (contentLength && parseInt(contentLength, 10) > 0) || transferEncoding;

  if (hasBody) {
    const contentType = req.headers['content-type'];
    const isMultipartUpload =
      Boolean(contentType &&
      contentType.toLowerCase().startsWith('multipart/form-data') &&
      ((req.path.includes('/downloads/') && req.path.endsWith('/file')) ||
       (req.path.includes('/blog/') && req.path.endsWith('/cover')) ||
       (req.path.includes('/gallery/') && req.path.endsWith('/image'))));

    if (isMultipartUpload) {
      next();
      return;
    }

    if (!contentType || !contentType.toLowerCase().startsWith('application/json')) {
      res.status(415).json({
        error: {
          code: ErrorCodes.UNSUPPORTED_MEDIA_TYPE,
          message: 'Content-Type must be application/json',
        },
      });
      return;
    }
  }

  next();
}
