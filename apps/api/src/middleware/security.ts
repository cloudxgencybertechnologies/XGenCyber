import type { Request, Response, NextFunction, RequestHandler } from 'express';
import helmet from 'helmet';

export function createSecurityHeaders(): RequestHandler[] {
  const helmetMiddleware = helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    frameguard: {
      action: 'deny',
    },
    hsts: {
      maxAge: 31536000, // 1 year (SEC-050)
      includeSubDomains: true,
    },
    noSniff: true, // X-Content-Type-Options: nosniff (SEC-053)
    referrerPolicy: {
      policy: 'strict-origin-when-cross-origin', // (SEC-053)
    },
    crossOriginOpenerPolicy: {
      policy: 'same-origin', // (SEC-053)
    },
    hidePoweredBy: true, // Remove X-Powered-By (SEC-054)
  });

  const additionalHeadersMiddleware = (_req: Request, res: Response, next: NextFunction): void => {
    // Disable sensitive browser features per SEC-053
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), vr=()',
    );
    // API responses must default to no-store to prevent caching authenticated or dynamic state
    res.setHeader('Cache-Control', 'no-store');
    next();
  };

  return [helmetMiddleware, additionalHeadersMiddleware];
}
