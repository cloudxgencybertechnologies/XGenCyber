import { Router, type Request, type Response, type NextFunction } from 'express';
import type { Types } from 'mongoose';
import { z } from 'zod';
import {
  ErrorCodes,
  IdParamSchema,
  CreateFaqSchema,
  UpdateFaqSchema,
  FaqScopeSchema,
  parseIfMatch,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Faq } from '../../models/Faq.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import {
  buildFaqRevalidationPaths,
  type RevalidationClient,
} from '../../services/revalidate.js';
import { toAdminFaq } from '../../lib/mappers.js';

const AdminFaqQuerySchema = z.strictObject({
  scope: FaqScopeSchema.optional(),
});

export function createAdminFaqsRouter(
  env: Env,
  revalidationClient: RevalidationClient,
): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/faqs' });

  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const lenientLimiter = createLenientAuthRateLimiter({ env });

  router.use(lenientLimiter);
  router.use(requireAuth);

  /**
   * GET /admin/faqs
   * Returns list of FAQs sorted by order, optionally filtered by scope.
   */
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const queryResult = AdminFaqQuerySchema.safeParse(req.query);
      if (!queryResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid query parameters',
            details: queryResult.error.format(),
          },
        });
        return;
      }

      const filter: Record<string, unknown> = {};
      if (queryResult.data.scope) {
        filter.scope = queryResult.data.scope;
      }

      const faqs = await Faq.find(filter).sort({ order: 1, createdAt: 1 });
      res.status(200).json({
        data: faqs.map((f) => toAdminFaq(f)),
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /admin/faqs
   * Creates an FAQ with revision 0.
   */
  router.post('/', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parseResult = CreateFaqSchema.safeParse(req.body);
      if (!parseResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid request body',
            details: parseResult.error.format(),
          },
        });
        return;
      }

      const input = parseResult.data;
      const created = await Faq.create({
        ...input,
        revision: 0,
      });

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

      await logAuditEvent({
        action: 'faq.create',
        entityType: 'Faq',
        entityId: String(created._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [
          { field: 'question', to: created.question },
          { field: 'scope', to: created.scope },
          { field: 'status', to: created.status },
          { field: 'order', to: created.order },
        ],
        ipHash,
        userAgent: req.get('user-agent'),
      });

      void revalidationClient.revalidate(buildFaqRevalidationPaths(created.scope));

      res.setHeader('ETag', `"${created.revision}"`);
      res.status(201).json({
        data: toAdminFaq(created),
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * PATCH /admin/faqs/:id
   * Conditionally updates an FAQ with If-Match check.
   */
  router.patch('/:id', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid FAQ ID',
          },
        });
        return;
      }
      const { id } = paramResult.data;

      const expectedRevision = parseIfMatch(req.headers['if-match']);
      if (expectedRevision === null) {
        res.status(428).json({
          error: {
            code: ErrorCodes.PRECONDITION_REQUIRED,
            message: 'If-Match header is required',
          },
        });
        return;
      }

      const parseResult = UpdateFaqSchema.safeParse(req.body);
      if (!parseResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid request body',
            details: parseResult.error.format(),
          },
        });
        return;
      }

      const updateData = parseResult.data;
      const currentDoc = await Faq.findById(id);
      if (!currentDoc) {
        res.status(404).json({
          error: {
            code: ErrorCodes.NOT_FOUND,
            message: 'FAQ not found',
          },
        });
        return;
      }

      const updated = await Faq.findOneAndUpdate(
        { _id: id, revision: expectedRevision },
        {
          $set: updateData,
          $inc: { revision: 1 },
        },
        { returnDocument: 'after', runValidators: true },
      );

      if (!updated) {
        const checkDoc = await Faq.findById(id);
        if (!checkDoc) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'FAQ not found',
            },
          });
          return;
        }
        res.status(409).json({
          error: {
            code: ErrorCodes.CONFLICT,
            message: 'Document revision mismatch',
          },
        });
        return;
      }

      const changes: Array<{ field: string; from?: unknown; to?: unknown }> = [];
      const docObj = currentDoc.toObject() as unknown as Record<string, unknown>;
      for (const [key, value] of Object.entries(updateData)) {
        const prevVal = docObj[key];
        if (JSON.stringify(prevVal) !== JSON.stringify(value)) {
          changes.push({ field: key, from: prevVal, to: value });
        }
      }

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

      await logAuditEvent({
        action: 'faq.update',
        entityType: 'Faq',
        entityId: String(updated._id),
        actor: req.user!._id as Types.ObjectId,
        changes,
        ipHash,
        userAgent: req.get('user-agent'),
      });

      void revalidationClient.revalidate(
        buildFaqRevalidationPaths(updated.scope, currentDoc.scope),
      );

      res.setHeader('ETag', `"${updated.revision}"`);
      res.status(200).json({
        data: toAdminFaq(updated),
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * DELETE /admin/faqs/:id
   * Conditionally deletes an FAQ with If-Match check.
   */
  router.delete('/:id', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid FAQ ID',
          },
        });
        return;
      }
      const { id } = paramResult.data;

      const expectedRevision = parseIfMatch(req.headers['if-match']);
      if (expectedRevision === null) {
        res.status(428).json({
          error: {
            code: ErrorCodes.PRECONDITION_REQUIRED,
            message: 'If-Match header is required',
          },
        });
        return;
      }

      const deleted = await Faq.findOneAndDelete({
        _id: id,
        revision: expectedRevision,
      });

      if (!deleted) {
        const checkDoc = await Faq.findById(id);
        if (!checkDoc) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'FAQ not found',
            },
          });
          return;
        }
        res.status(409).json({
          error: {
            code: ErrorCodes.CONFLICT,
            message: 'Document revision mismatch',
          },
        });
        return;
      }

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

      await logAuditEvent({
        action: 'faq.delete',
        entityType: 'Faq',
        entityId: String(deleted._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [],
        ipHash,
        userAgent: req.get('user-agent'),
      });

      void revalidationClient.revalidate(buildFaqRevalidationPaths(deleted.scope));

      res.status(200).json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
