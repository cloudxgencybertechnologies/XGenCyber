import type { Request, Response, NextFunction } from 'express';
import { ErrorCodes } from '@site/shared';
import { logger } from '../lib/logger.js';

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: ErrorCodes.NOT_FOUND,
      message: 'Route not found',
    },
  });
}

interface HttpError extends Error {
  status?: number;
  statusCode?: number;
  type?: string;
  code?: number | string;
  name: string;
}

export function errorHandler(
  err: HttpError,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Body-parser payload too large (SEC-034)
  if (err.type === 'entity.too.large' || err.status === 413 || err.statusCode === 413) {
    res.status(413).json({
      error: {
        code: ErrorCodes.PAYLOAD_TOO_LARGE,
        message: 'Payload exceeds 100kb limit',
      },
    });
    return;
  }

  // Body-parser malformed JSON syntax error
  if (
    err instanceof SyntaxError &&
    (err.status === 400 || err.statusCode === 400 || err.type === 'entity.parse.failed')
  ) {
    res.status(400).json({
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Malformed JSON payload',
      },
    });
    return;
  }

  // Mongoose duplicate key error (code 11000)
  if (err.code === 11000 || String(err.code) === '11000') {
    res.status(409).json({
      error: {
        code: ErrorCodes.CONFLICT,
        message: 'Resource already exists',
      },
    });
    return;
  }

  // Mongoose ValidationError or CastError
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    res.status(400).json({
      error: {
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Validation failed',
      },
    });
    return;
  }

  // Log full error details and stack trace server-side only (SEC-064)
  logger.error(
    {
      requestId: req.id,
      path: req.path,
      method: req.method,
      err: {
        message: err.message,
        name: err.name,
        stack: err.stack,
      },
    },
    'Unhandled server error',
  );

  // Return generic error to client without stack traces or path disclosure (SEC-064)
  res.status(500).json({
    error: {
      code: ErrorCodes.INTERNAL,
      message: 'Internal server error',
    },
  });
}
