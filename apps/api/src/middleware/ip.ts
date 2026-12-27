import type { Request, Response, NextFunction } from 'express';
import { ErrorCodes } from '@site/shared';
import { logger } from '../lib/logger.js';

export function enforceClientIp(req: Request, res: Response, next: NextFunction): void {
  if (!req.ip) {
    logger.error({ requestId: req.id }, 'Client IP could not be determined');
    res.status(500).json({
      error: {
        code: ErrorCodes.INTERNAL,
        message: 'An unexpected internal error occurred',
      },
    });
    return;
  }
  next();
}
