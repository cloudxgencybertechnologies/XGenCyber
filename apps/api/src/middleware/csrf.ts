import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { ErrorCodes } from '@site/shared';
import { timingSafeEqualStrings } from '../lib/crypto.js';
import { computeCsrfToken } from '../services/session.js';
import type { SessionDocument } from '../models/Session.js';

export interface AuthenticatedRequest extends Request {
  session?: SessionDocument;
}

/**
 * Creates middleware to validate session-bound CSRF token (X-CSRF-Token header)
 * on state-changing requests (SEC-008).
 * Token is derived deterministically as HMAC(sessionIdHash + ':' + userId, SESSION_SECRET)
 * and compared in constant time to prevent timing side channels.
 */
export function createCsrfMiddleware(sessionSecret: string): RequestHandler {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
    if (!mutatingMethods.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const session = req.session;
    if (!session || !session.sessionIdHash || !session.userId) {
      res.status(403).json({
        error: {
          code: ErrorCodes.CSRF_INVALID,
          message: 'No active session found for CSRF validation',
        },
      });
      return;
    }

    const providedToken = req.headers['x-csrf-token'];
    if (typeof providedToken !== 'string' || !providedToken) {
      res.status(403).json({
        error: {
          code: ErrorCodes.CSRF_INVALID,
          message: 'Invalid or missing CSRF token',
        },
      });
      return;
    }

    const expectedToken = computeCsrfToken(session.sessionIdHash, session.userId, sessionSecret);
    if (!timingSafeEqualStrings(providedToken, expectedToken)) {
      res.status(403).json({
        error: {
          code: ErrorCodes.CSRF_INVALID,
          message: 'Invalid or missing CSRF token',
        },
      });
      return;
    }

    next();
  };
}
