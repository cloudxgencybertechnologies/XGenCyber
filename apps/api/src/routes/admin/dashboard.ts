import { Router, type Request, type Response, type NextFunction } from 'express';
import mongoose from 'mongoose';
import type { Env } from '../../config/env.js';
import { Lead } from '../../models/Lead.js';
import { Service } from '../../models/Service.js';
import { AuditLog } from '../../models/AuditLog.js';
import { requireAuth } from '../../middleware/auth.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';

export function createAdminDashboardRouter(env: Env): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/dashboard' });

  const lenientLimiter = createLenientAuthRateLimiter({ env });
  router.use(lenientLimiter);
  router.use(requireAuth);

  /**
   * GET /admin/dashboard
   * Returns aggregated dashboard metrics (D9).
   * Strictly returns ONLY newLeads, leadsLast30Days, servicesByStatus, recentAudit.
   */
  router.get('/', async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      const [newLeads, leadsLast30Days, publishedServices, draftServices, recentAuditDocs] =
        await Promise.all([
          Lead.countDocuments({ status: 'new' }),
          Lead.countDocuments({ createdAt: mongoose.trusted({ $gte: thirtyDaysAgo }) }),
          Service.countDocuments({ status: 'published' }),
          Service.countDocuments({ status: 'draft' }),
          AuditLog.find({})
            .sort({ at: -1 })
            .limit(5)
            .lean(),
        ]);

      res.status(200).json({
        data: {
          newLeads,
          leadsLast30Days,
          servicesByStatus: {
            published: publishedServices,
            draft: draftServices,
          },
          recentAudit: recentAuditDocs.map((doc) => ({
            action: doc.action,
            entityType: doc.entityType,
            at: new Date(doc.at),
          })),
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
