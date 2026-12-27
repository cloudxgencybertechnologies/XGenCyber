import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { ErrorCodes } from '@site/shared';
import type { Env } from '../config/env.js';
import { getSessionCookieName, clearSessionCookie, isValidSessionToken } from '../lib/cookie.js';
import { findSessionByToken, validateAndTouchSession } from '../services/session.js';
import { User, type UserDocument } from '../models/User.js';
import type { SessionDocument } from '../models/Session.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      session?: SessionDocument;
      user?: UserDocument;
    }
  }
}

/**
 * Creates the core session resolver middleware.
 * Attaches req.session and req.user on valid, active sessions.
 * Enforces idle and absolute timeouts, and verifies user exists and isActive === true on EVERY request (SEC-007).
 */
export function createSessionResolver(env: Env): RequestHandler {
  const cookieName = getSessionCookieName(env);

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const rawToken = req.cookies?.[cookieName];

    if (!rawToken || typeof rawToken !== 'string') {
      next();
      return;
    }

    if (!isValidSessionToken(rawToken)) {
      clearSessionCookie(res, env);
      next();
      return;
    }

    try {
      const session = await findSessionByToken(rawToken);
      if (!session) {
        clearSessionCookie(res, env);
        next();
        return;
      }

      const touchResult = await validateAndTouchSession(session);
      if (!touchResult.valid || !touchResult.session) {
        clearSessionCookie(res, env);
        next();
        return;
      }

      // Verify user exists and isActive === true on every request (SEC-007)
      // Exclude sensitive MFA secretEnc, recoveryCodeHashes, and passwordHash from general session memory
      const user = await User.findById(session.userId).select(
        '-mfa.secretEnc -mfa.recoveryCodeHashes',
      );
      if (!user || !user.isActive) {
        // Destroy invalid session immediately
        await session.deleteOne();
        clearSessionCookie(res, env);
        next();
        return;
      }

      req.session = touchResult.session;
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Requires fully authenticated session (stage === 'authenticated').
 */
export const requireAuth: RequestHandler = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.session || !req.user) {
    res.status(401).json({
      error: {
        code: ErrorCodes.UNAUTHENTICATED,
        message: 'Authentication required',
      },
    });
    return;
  }

  if (req.session.stage !== 'authenticated') {
    res.status(403).json({
      error: {
        code: ErrorCodes.MFA_REQUIRED,
        message: 'MFA verification required',
      },
    });
    return;
  }

  next();
};

/**
 * Requires pending MFA session (stage === 'pending_mfa').
 */
export const requirePendingMfa: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.session || !req.user) {
    res.status(401).json({
      error: {
        code: ErrorCodes.UNAUTHENTICATED,
        message: 'Authentication required',
      },
    });
    return;
  }

  if (req.session.stage !== 'pending_mfa') {
    res.status(403).json({
      error: {
        code: ErrorCodes.FORBIDDEN,
        message: 'Invalid session stage for MFA verification',
      },
    });
    return;
  }

  next();
};

/**
 * Requires pending enrollment session (stage === 'pending_enrollment').
 */
export const requirePendingEnrollment: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.session || !req.user) {
    res.status(401).json({
      error: {
        code: ErrorCodes.UNAUTHENTICATED,
        message: 'Authentication required',
      },
    });
    return;
  }

  if (req.session.stage !== 'pending_enrollment') {
    res.status(403).json({
      error: {
        code: ErrorCodes.FORBIDDEN,
        message: 'Invalid session stage for MFA enrollment',
      },
    });
    return;
  }

  next();
};

/**
 * Requires any valid active session (for logout or csrf endpoints).
 */
export const requireAnySession: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.session || !req.user) {
    res.status(401).json({
      error: {
        code: ErrorCodes.UNAUTHENTICATED,
        message: 'Authentication required',
      },
    });
    return;
  }

  next();
};
