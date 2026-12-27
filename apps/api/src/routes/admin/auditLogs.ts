import { Router, type Request, type Response, type NextFunction } from 'express';
import mongoose from 'mongoose';
import { ErrorCodes, QueryAuditLogsSchema } from '@site/shared';
import type { Env } from '../../config/env.js';
import { AuditLog } from '../../models/AuditLog.js';
import { requireAuth } from '../../middleware/auth.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';
import { toAdminAuditLogItem } from '../../lib/mappers.js';

export function createAdminAuditLogsRouter(env: Env): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/audit-logs' });

  const lenientLimiter = createLenientAuthRateLimiter({ env });
  router.use(lenientLimiter);
  router.use(requireAuth);

  /**
   * GET /admin/audit-logs
   * Returns paginated audit log entries with filters (D9).
   * Strictly omits ipHash and userAgent from DTOs (SEC-071).
   */
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parseResult = QueryAuditLogsSchema.safeParse(req.query);
      if (!parseResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid query parameters',
            details: parseResult.error.format(),
          },
        });
        return;
      }

      const { entityType, actor, from, to, page, limit } = parseResult.data;
      const effectiveLimit = Math.min(Math.max(limit, 1), 50);
      const effectivePage = Math.max(page, 1);
      const skip = (effectivePage - 1) * effectiveLimit;

      const filter: Record<string, unknown> = {};

      if (entityType) {
        filter.entityType = entityType;
      }
      if (actor) {
        filter.actor = actor;
      }
      if (from || to) {
        const atFilter: Record<string, unknown> = {};
        if (from) atFilter.$gte = from;
        if (to) atFilter.$lte = to;
        filter.at = mongoose.trusted(atFilter);
      }

      const [logs, total] = await Promise.all([
        AuditLog.find(filter)
          .sort({ at: -1 })
          .skip(skip)
          .limit(effectiveLimit)
          .lean(),
        AuditLog.countDocuments(filter),
      ]);

      res.status(200).json({
        data: logs.map((log) => toAdminAuditLogItem(log)),
        meta: {
          total,
          page: effectivePage,
          limit: effectiveLimit,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
