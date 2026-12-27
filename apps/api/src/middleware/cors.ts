import type { Request, Response, NextFunction, RequestHandler } from 'express';
import cors from 'cors';
import { ErrorCodes } from '@site/shared';

export interface CorsConfig {
  webOrigin: string;
  adminOrigin: string;
}

export function createAdminCors(adminOrigin: string): RequestHandler {
  return cors({
    origin: (origin, callback) => {
      // Allow exact match with ADMIN_ORIGIN or undefined (non-browser)
      if (!origin || origin === adminOrigin) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id', 'If-Match'],
    exposedHeaders: ['ETag', 'Retry-After'],
    maxAge: 600,
  });
}

export function createLeadsCors(webOrigin: string): RequestHandler {
  return cors({
    origin: (origin, callback) => {
      if (!origin || origin === webOrigin) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: false,
    methods: ['POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Request-Id'],
    exposedHeaders: ['Retry-After'],
    maxAge: 600,
  });
}

export function requireAdminOrigin(adminOrigin: string): RequestHandler {
  const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!mutatingMethods.has(req.method.toUpperCase())) {
      next();
      return;
    }
    const origin = req.headers.origin;
    if (!origin || origin !== adminOrigin) {
      res.status(403).json({
        error: {
          code: ErrorCodes.FORBIDDEN,
          message: 'Forbidden',
        },
      });
      return;
    }
    next();
  };
}

export function requireWebOrigin(webOrigin: string): RequestHandler {
  const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!mutatingMethods.has(req.method.toUpperCase())) {
      next();
      return;
    }
    const origin = req.headers.origin;
    if (origin && origin !== webOrigin) {
      res.status(403).json({
        error: {
          code: ErrorCodes.FORBIDDEN,
          message: 'Forbidden',
        },
      });
      return;
    }
    next();
  };
}
