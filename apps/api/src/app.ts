import express, { type Express, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import { HealthResponseSchema } from '@site/shared';
import { validateEnv, type Env } from './config/env.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createSecurityHeaders } from './middleware/security.js';
import { createAdminCors, createLeadsCors, requireAdminOrigin, requireWebOrigin } from './middleware/cors.js';
import { enforceJsonContentType } from './middleware/contentType.js';
import { notFoundHandler, errorHandler } from './middleware/error.js';
import { logger } from './lib/logger.js';
import { enforceClientIp } from './middleware/ip.js';
import { createSessionResolver, requireAuth } from './middleware/auth.js';
import { createAdminAuthRouter } from './routes/admin/auth.js';
import { createAdminUsersRouter } from './routes/admin/users.js';
import { createAdminGroupsRouter } from './routes/admin/groups.js';
import { createAdminServicesRouter } from './routes/admin/services.js';
import { createAdminSettingsRouter } from './routes/admin/settings.js';
import { createAdminTeamRouter } from './routes/admin/team.js';
import { createAdminFaqsRouter } from './routes/admin/faqs.js';
import { createAdminLeadsRouter, type AdminLeadsRouterOptions } from './routes/admin/leads.js';
import { createAdminDashboardRouter } from './routes/admin/dashboard.js';
import { createAdminAuditLogsRouter } from './routes/admin/auditLogs.js';
import { createAdminDownloadsRouter } from './routes/admin/downloads.js';
import { createAdminBlogRouter } from './routes/admin/blog.js';
import { createAdminNewsroomRouter } from './routes/admin/newsroom.js';
import { createAdminTestimonialsRouter } from './routes/admin/testimonials.js';
import { createAdminGalleryRouter } from './routes/admin/gallery.js';
import { createPublicReadRouter } from './routes/public/read.js';
import { createPublicLeadsRouter } from './routes/public/leads.js';
import { createPublicDownloadsRouter } from './routes/public/downloads.js';
import { createPublicBlogRouter } from './routes/public/blog.js';
import { createPublicNewsroomRouter } from './routes/public/newsroom.js';
import { createPublicTestimonialsRouter } from './routes/public/testimonials.js';
import { createPublicGalleryRouter } from './routes/public/gallery.js';

import { mailer } from './services/mailer.js';
import { createTransportFromEnv, type EmailTransport } from './services/transports/index.js';
import type { CaptchaVerifier } from './services/captcha.js';
import { createRevalidationClient, type RevalidationClient } from './services/revalidate.js';

export interface AppOptions {
  env?: Env;
  configureRoutes?: (app: Express) => void;
  emailTransport?: EmailTransport;
  captchaVerifier?: CaptchaVerifier;
  revalidationClient?: RevalidationClient;
  leadsOptions?: AdminLeadsRouterOptions;
}

export function createApp(options?: AppOptions): Express {
  const env = options?.env ?? (process.env.NODE_ENV === 'test' ? (process.env as unknown as Env) : validateEnv());

  const transport = options?.emailTransport ?? createTransportFromEnv(env);
  mailer.configure({ transport, fromEmail: env.EMAIL_FROM });
  const revalidationClient = options?.revalidationClient ?? createRevalidationClient(env);

  const app = express();

  // Explicitly configure query parser to "simple" (Node native querystring; prevents object injection like ?a[$ne]=1)
  app.set('query parser', 'simple');

  // Configure trust proxy with exact hop count from env; never set to boolean true
  const hops = env.TRUST_PROXY_HOPS ?? 0;
  app.set('trust proxy', hops > 0 ? hops : false);

  // Set case sensitive and strict routing
  app.set('case sensitive routing', true);
  app.set('strict routing', true);

  // 1. Request ID attribution mounted first (attaches req.id and X-Request-Id response header)
  app.use(requestIdMiddleware);

  // 1b. Global fail-closed middleware on missing req.ip (SEC-002, Requirement 11)
  app.use(enforceClientIp);

  // 2. HTTP Security headers (Helmet CSP default-src none, HSTS, nosniff, COOP, Permissions-Policy, Cache-Control: no-store)
  const securityMiddlewares = createSecurityHeaders();
  securityMiddlewares.forEach((m) => app.use(m));

  // 3. Request timing & safe logging middleware (allowlist: method, clean path, status, requestId, duration)
  app.use((req: Request, res: Response, next) => {
    const startTime = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startTime) / 1_000_000;
      const cleanPath = (req.originalUrl || req.url || '').split('?')[0];

      logger.info(
        {
          requestId: req.id,
          method: req.method,
          path: cleanPath,
          status: res.statusCode,
          duration: `${durationMs.toFixed(2)}ms`,
        },
        'HTTP request completed',
      );
    });
    next();
  });

  // 4. Content-Type enforcement for write requests (application/json required, 415 otherwise)
  app.use(enforceJsonContentType);

  // 5. Cookie parser & body parser with strict 100kb limit (SEC-034)
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  // 7. Core Health route (generic, no internal or version disclosure: SEC-072)
  app.get('/api/v1/health', (_req: Request, res: Response) => {
    const response = HealthResponseSchema.parse({ status: 'ok' });
    res.json(response);
  });

  // 8. Route-specific CORS configurations and origin validation:
  // Admin routes: allow only ADMIN_ORIGIN with credentials
  const adminCors = createAdminCors(env.ADMIN_ORIGIN);
  app.use('/api/v1/admin', adminCors, requireAdminOrigin(env.ADMIN_ORIGIN));

  // Public lead submission: allow only WEB_ORIGIN
  const leadsCors = createLeadsCors(env.WEB_ORIGIN);
  app.use('/api/v1/public/leads', leadsCors, requireWebOrigin(env.WEB_ORIGIN));

  // 9. Session resolver and admin auth / user routers
  app.use('/api/v1/admin', createSessionResolver(env));
  app.use('/api/v1/admin/auth', createAdminAuthRouter(env));
  app.use('/api/v1/admin/users', createAdminUsersRouter(env));
  app.use('/api/v1/admin/groups', createAdminGroupsRouter(env, revalidationClient));
  app.use('/api/v1/admin/services', createAdminServicesRouter(env, revalidationClient));
  app.use('/api/v1/admin/settings', createAdminSettingsRouter(env, revalidationClient));
  app.use('/api/v1/admin/team', createAdminTeamRouter(env, revalidationClient));
  app.use('/api/v1/admin/faqs', createAdminFaqsRouter(env, revalidationClient));
  app.use('/api/v1/admin/leads', createAdminLeadsRouter(env, options?.leadsOptions));
  app.use('/api/v1/admin/dashboard', createAdminDashboardRouter(env));
  app.use('/api/v1/admin/audit-logs', createAdminAuditLogsRouter(env));
  app.use('/api/v1/admin/downloads', createAdminDownloadsRouter(env, revalidationClient));
  app.use('/api/v1/admin/blog', createAdminBlogRouter(env, revalidationClient));
  app.use('/api/v1/admin/newsroom', createAdminNewsroomRouter(env, revalidationClient));
  app.use('/api/v1/admin/testimonials', createAdminTestimonialsRouter(env, revalidationClient));
  app.use('/api/v1/admin/gallery', createAdminGalleryRouter(env, revalidationClient));

  // Ping routes protected under SEC-023
  app.get('/api/v1/admin/ping', requireAuth, (_req: Request, res: Response) => {
    res.json({ message: 'admin pong' });
  });

  app.post('/api/v1/admin/ping', requireAuth, (_req: Request, res: Response) => {
    res.json({ message: 'admin post ok' });
  });

  app.use(
    '/api/v1/public/leads',
    createPublicLeadsRouter({
      env,
      captchaVerifier: options?.captchaVerifier,
    }),
  );

  // Public read router (no CORS headers, rate limited)
  app.use('/api/v1/public/downloads', createPublicDownloadsRouter(env));
  app.use('/api/v1/public/blog', createPublicBlogRouter(env));
  app.use('/api/v1/public/newsroom', createPublicNewsroomRouter(env));
  app.use('/api/v1/public/testimonials', createPublicTestimonialsRouter(env));
  app.use('/api/v1/public/gallery', createPublicGalleryRouter(env));
  app.use('/api/v1/public', createPublicReadRouter());

  // Allow tests or extensions to register custom routes before notFoundHandler
  if (options?.configureRoutes) {
    options.configureRoutes(app);
  }

  // 10. Unknown route handler (JSON 404)
  app.use(notFoundHandler);

  // 11. Central error handler
  app.use(errorHandler);

  return app;
}
