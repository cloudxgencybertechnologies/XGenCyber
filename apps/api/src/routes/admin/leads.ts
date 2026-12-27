import { Router, type Request, type Response, type NextFunction } from 'express';
import mongoose, { type Types } from 'mongoose';
import {
  ErrorCodes,
  IdParamSchema,
  AdminLeadsQuerySchema,
  UpdateLeadStatusRequestSchema,
  AddLeadNoteRequestSchema,
  parseIfMatch,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Lead } from '../../models/Lead.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { createLenientAuthRateLimiter, createExportRateLimiter } from '../../middleware/rateLimiter.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { hashLeadEmailForAudit } from '../../lib/auditHash.js';
import { toAdminLeadListItem, toAdminLeadDetail } from '../../lib/mappers.js';
import { formatCsvRow, LEAD_EXPORT_COLUMNS } from '../../lib/csv.js';
import { logger } from '../../lib/logger.js';

export interface AdminLeadsRouterOptions {
  exportLimit?: number;
}

export function createAdminLeadsRouter(
  env: Env,
  options?: AdminLeadsRouterOptions,
): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/leads' });

  const exportLimit = options?.exportLimit ?? 10000;

  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const lenientLimiter = createLenientAuthRateLimiter({ env });

  router.use(lenientLimiter);
  router.use(requireAuth);

  /**
   * GET /admin/leads
   * Paginated leads list with filters (status, interestCategory, date range, substring search q).
   */
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parseResult = AdminLeadsQuerySchema.safeParse(req.query);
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

      const { status, interestCategory, q, from, to, page, limit } = parseResult.data;
      const effectiveLimit = Math.min(Math.max(limit, 1), 50);
      const effectivePage = Math.max(page, 1);
      const skip = (effectivePage - 1) * effectiveLimit;

      const filter: Record<string, unknown> = {};

      if (status) {
        filter.status = status;
      }
      if (interestCategory) {
        filter.interestCategory = interestCategory;
      }
      if (from || to) {
        const createdAtFilter: Record<string, unknown> = {};
        if (from) createdAtFilter.$gte = from;
        if (to) createdAtFilter.$lte = to;
        filter.createdAt = mongoose.trusted(createdAtFilter);
      }
      if (q) {
        const qLower = q.toLowerCase();
        const searchTarget = { $literal: qLower };
        filter.$expr = mongoose.trusted({
          $or: [
            { $gte: [{ $indexOfCP: [{ $toLower: { $ifNull: ['$name', ''] } }, searchTarget] }, 0] },
            { $gte: [{ $indexOfCP: [{ $toLower: { $ifNull: ['$email', ''] } }, searchTarget] }, 0] },
            { $gte: [{ $indexOfCP: [{ $toLower: { $ifNull: ['$company', ''] } }, searchTarget] }, 0] },
            { $gte: [{ $indexOfCP: [{ $toLower: { $ifNull: ['$message', ''] } }, searchTarget] }, 0] },
          ],
        });
      }

      const [leads, total] = await Promise.all([
        Lead.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(effectiveLimit)
          .lean(),
        Lead.countDocuments(filter),
      ]);

      res.status(200).json({
        data: leads.map((l) => toAdminLeadListItem(l)),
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

  /**
   * GET /admin/leads/export.csv
   * Streams CSV export of leads with formula neutralization and row cap (D4, D5).
   * Declared BEFORE /:id.
   */
  router.get(
    '/export.csv',
    createExportRateLimiter({ env }),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = AdminLeadsQuerySchema.safeParse(req.query);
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

        const { status, interestCategory, q, from, to } = parseResult.data;
        const filter: Record<string, unknown> = {};

        if (status) {
          filter.status = status;
        }
        if (interestCategory) {
          filter.interestCategory = interestCategory;
        }
        if (from || to) {
          const createdAtFilter: Record<string, unknown> = {};
          if (from) createdAtFilter.$gte = from;
          if (to) createdAtFilter.$lte = to;
          filter.createdAt = mongoose.trusted(createdAtFilter);
        }
        if (q) {
          const qLower = q.toLowerCase();
          const searchTarget = { $literal: qLower };
          filter.$expr = mongoose.trusted({
            $or: [
              { $gte: [{ $indexOfCP: [{ $toLower: { $ifNull: ['$name', ''] } }, searchTarget] }, 0] },
              { $gte: [{ $indexOfCP: [{ $toLower: { $ifNull: ['$email', ''] } }, searchTarget] }, 0] },
              { $gte: [{ $indexOfCP: [{ $toLower: { $ifNull: ['$company', ''] } }, searchTarget] }, 0] },
              { $gte: [{ $indexOfCP: [{ $toLower: { $ifNull: ['$message', ''] } }, searchTarget] }, 0] },
            ],
          });
        }

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="leads-export.csv"');
        res.setHeader('Cache-Control', 'no-store');

        res.write('\uFEFF');
        res.write(formatCsvRow([...LEAD_EXPORT_COLUMNS]));

        const cursor = Lead.find(filter)
          .sort({ createdAt: -1 })
          .limit(exportLimit)
          .batchSize(100)
          .lean()
          .cursor();

        let rowCount = 0;
        let aborted = false;

        res.on('close', () => {
          if (!res.writableFinished) {
            aborted = true;
            void cursor.close()?.catch?.(() => {});
          }
        });

        try {
          for await (const doc of cursor) {
            if (aborted || !res.writable) break;
            const row = [
              String(doc._id),
              doc.createdAt,
              doc.name,
              doc.email,
              doc.company ?? '',
              doc.phone ?? '',
              doc.interestCategory,
              doc.serviceTitleSnapshot ?? '',
              doc.status,
              doc.message,
              doc.consent?.at ?? '',
              doc.consent?.policyVersion ?? '',
              doc.source?.page ?? '',
            ];
            const line = formatCsvRow(row);
            rowCount++;
            if (!res.write(line)) {
              await new Promise<void>((resolve) => {
                const done = () => {
                  res.off('drain', done);
                  res.off('close', done);
                  resolve();
                };
                res.once('drain', done);
                res.once('close', done);
              });
            }
          }

          if (!aborted && !res.writableEnded) {
            await new Promise<void>((resolve) => {
              res.once('finish', () => resolve());
              res.once('close', () => resolve());
              res.end();
            });
          }
        } catch (streamErr) {
          const isCursorExhausted =
            (streamErr as { name?: string })?.name === 'MongoCursorExhaustedError';
          const isClientAbort = aborted || res.destroyed || !res.writable || isCursorExhausted;
          aborted = true;
          if (isClientAbort) {
            logger.warn(
              { reason: (streamErr as Error)?.message || 'Client closed connection' },
              'CSV export stream aborted by client',
            );
          } else {
            logger.error({ err: streamErr }, 'Error during CSV stream export');
          }
          try {
            await cursor.close();
          } catch {
            // ignore
          }
          if (!res.writableEnded) {
            res.destroy(streamErr as Error);
          }
        } finally {
          try {
            await cursor.close();
          } catch {
            // ignore
          }
        }

        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

        await logAuditEvent({
          action: 'lead.export',
          entityType: 'Lead',
          entityId: null,
          actor: req.user!._id as Types.ObjectId,
          changes: [
            {
              field: 'export',
              to: {
                rowCount,
                status: aborted || !res.writableFinished ? 'aborted' : 'completed',
                filters: {
                  status,
                  interestCategory,
                  q: q ? '[FILTERED]' : undefined,
                  from: from ? from.toISOString() : undefined,
                  to: to ? to.toISOString() : undefined,
                },
              },
            },
          ],
          ipHash,
          userAgent: req.get('user-agent'),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /admin/leads/:id
   * Detail view of a lead. Omits ipHash & userAgent (SEC-030).
   */
  router.get('/:id', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid lead ID',
          },
        });
        return;
      }
      const { id } = paramResult.data;

      const lead = await Lead.findById(id);
      if (!lead) {
        res.status(404).json({
          error: {
            code: ErrorCodes.NOT_FOUND,
            message: 'Lead not found',
          },
        });
        return;
      }

      res.setHeader('ETag', `"${lead.revision}"`);
      res.status(200).json({
        data: toAdminLeadDetail(lead),
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * PATCH /admin/leads/:id
   * Updates lead status. Requires If-Match header and increments revision (D1).
   */
  router.patch('/:id', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid lead ID',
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

      const parseResult = UpdateLeadStatusRequestSchema.safeParse(req.body);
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

      const beforeDoc = await Lead.findOneAndUpdate(
        { _id: id, revision: expectedRevision },
        {
          $set: { status: input.status },
          $inc: { revision: 1 },
        },
        { returnDocument: 'before', runValidators: true },
      );

      if (!beforeDoc) {
        const checkDoc = await Lead.findById(id);
        if (!checkDoc) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Lead not found',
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

      const updatedView = {
        ...beforeDoc.toObject(),
        status: input.status,
        revision: beforeDoc.revision + 1,
        updatedAt: new Date(),
      };

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
      const emailHash = hashLeadEmailForAudit(beforeDoc.email, env.THROTTLE_SALT);

      await logAuditEvent({
        action: 'lead.status',
        entityType: 'Lead',
        entityId: String(beforeDoc._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [
          { field: 'emailHash', to: emailHash },
          { field: 'status', from: beforeDoc.status, to: input.status },
        ],
        ipHash,
        userAgent: req.get('user-agent'),
      });

      res.setHeader('ETag', `"${updatedView.revision}"`);
      res.status(200).json({
        data: toAdminLeadDetail(updatedView),
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /admin/leads/:id/notes
   * Appends a note. Does NOT require If-Match and does NOT bump revision (D1).
   * Enforces 100-note cap in filter atomically.
   */
  router.post('/:id/notes', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid lead ID',
          },
        });
        return;
      }
      const { id } = paramResult.data;

      const parseResult = AddLeadNoteRequestSchema.safeParse(req.body);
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
      const newNote = {
        authorId: req.user!._id as Types.ObjectId,
        text: input.text,
        at: new Date(),
      };

      const updated = await Lead.findOneAndUpdate(
        { _id: id, 'notes.99': mongoose.trusted({ $exists: false }) },
        { $push: { notes: newNote } },
        { returnDocument: 'after', runValidators: true },
      );

      if (!updated) {
        const checkDoc = await Lead.findById(id);
        if (!checkDoc) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Lead not found',
            },
          });
          return;
        }
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Maximum 100 notes per lead reached',
          },
        });
        return;
      }

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
      const emailHash = hashLeadEmailForAudit(updated.email, env.THROTTLE_SALT);

      await logAuditEvent({
        action: 'lead.note',
        entityType: 'Lead',
        entityId: String(updated._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [
          { field: 'emailHash', to: emailHash },
          { field: 'note.added' },
        ],
        ipHash,
        userAgent: req.get('user-agent'),
      });

      res.setHeader('ETag', `"${updated.revision}"`);
      res.status(200).json({
        data: toAdminLeadDetail(updated),
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * DELETE /admin/leads/:id
   * Requires If-Match and deletes lead.
   */
  router.delete('/:id', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid lead ID',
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

      const deleted = await Lead.findOneAndDelete({
        _id: id,
        revision: expectedRevision,
      });

      if (!deleted) {
        const checkDoc = await Lead.findById(id);
        if (!checkDoc) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Lead not found',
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
      const emailHash = hashLeadEmailForAudit(deleted.email, env.THROTTLE_SALT);

      await logAuditEvent({
        action: 'lead.delete',
        entityType: 'Lead',
        entityId: String(deleted._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [
          { field: 'emailHash', to: emailHash },
        ],
        ipHash,
        userAgent: req.get('user-agent'),
      });

      res.status(200).json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
