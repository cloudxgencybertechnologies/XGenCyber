import type { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'node:crypto';

// Strict format for client-supplied request IDs (alphanumeric, dash, underscore, 16-64 chars)
const validRequestIdRegex = /^[a-zA-Z0-9_-]{16,64}$/;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      id: string;
      validated?: {
        body?: unknown;
        query?: unknown;
        params?: unknown;
      };
    }
  }
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = req.headers['x-request-id'];

  let id: string;
  if (typeof incomingId === 'string' && validRequestIdRegex.test(incomingId)) {
    id = incomingId;
  } else {
    id = randomUUID();
  }

  req.id = id;
  res.setHeader('X-Request-Id', id);
  next();
}
