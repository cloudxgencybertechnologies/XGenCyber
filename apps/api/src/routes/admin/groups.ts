import { Router, type Request, type Response, type NextFunction } from 'express';
import mongoose, { type Types } from 'mongoose';
import {
  ErrorCodes,
  CreateServiceGroupSchema,
  UpdateServiceGroupSchema,
  IdParamSchema,
  parseIfMatch,
  type ServiceGroup as ISharedGroup,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { ServiceGroup, type IServiceGroup } from '../../models/ServiceGroup.js';
import { Service } from '../../models/Service.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';
import { logAuditEvent, buildGroupAuditChanges } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { buildGroupRevalidationPaths, type RevalidationClient } from '../../services/revalidate.js';

function toAdminGroup(doc: IServiceGroup & { _id?: unknown; id?: unknown }): ISharedGroup {
  return {
    id: String(doc._id ?? doc.id),
    name: doc.name,
    slug: doc.slug,
    category: doc.category,
    order: doc.order,
    revision: doc.revision ?? 0,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function createAdminGroupsRouter(env: Env, revalidationClient: RevalidationClient): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/groups' });

  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const lenientLimiter = createLenientAuthRateLimiter({ env });

  router.use(lenientLimiter);
  router.use(requireAuth);

  /**
   * GET /admin/groups
   * Lists all service groups sorted by category, then order (capped at 200).
   */
  router.get('/', async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const groups = await ServiceGroup.find({})
        .sort({ category: 1, order: 1 })
        .limit(200)
        .lean();

      const total = await ServiceGroup.countDocuments({});

      res.status(200).json({
        data: groups.map((g) => toAdminGroup(g as unknown as IServiceGroup)),
        meta: { total },
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /admin/groups
   * Creates a new service group. Revision starts at 0.
   */
  router.post(
    '/',
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = CreateServiceGroupSchema.safeParse(req.body);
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

        const { name, slug, category, order } = parseResult.data;

        // Check duplicate slug within same category (409 CONFLICT)
        const existing = await ServiceGroup.findOne({ category, slug });
        if (existing) {
          res.status(409).json({
            error: {
              code: ErrorCodes.CONFLICT,
              message: `Service group slug '${slug}' already exists in category '${category}'`,
            },
          });
          return;
        }

        const newGroup = await ServiceGroup.create({
          name,
          slug,
          category,
          order,
          revision: 0,
        });

        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

        await logAuditEvent({
          actor: req.user!._id as Types.ObjectId,
          action: 'group.create',
          entityType: 'ServiceGroup',
          entityId: String(newGroup._id),
          changes: [
            { field: 'name', to: newGroup.name },
            { field: 'slug', to: newGroup.slug },
            { field: 'category', to: newGroup.category },
            { field: 'order', to: newGroup.order },
          ],
          ipHash,
          userAgent: req.get('user-agent'),
        });

        void revalidationClient.revalidate(buildGroupRevalidationPaths());

        res.set('ETag', '"0"');
        res.status(201).json({
          data: toAdminGroup(newGroup),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * PATCH /admin/groups/:id
   * Updates a service group. Requires If-Match: "<revision>".
   */
  router.patch(
    '/:id',
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const paramResult = IdParamSchema.safeParse(req.params);
        if (!paramResult.success) {
          res.status(400).json({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: 'Invalid group id parameter',
              details: paramResult.error.format(),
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

        const parseResult = UpdateServiceGroupSchema.safeParse(req.body);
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
        const currentGroup = await ServiceGroup.findById(id);
        if (!currentGroup) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Service group not found',
            },
          });
          return;
        }

        // Slug immutability once referenced by any service (D9)
        if (updateData.slug && updateData.slug !== currentGroup.slug) {
          const isReferenced = await Service.exists({ group: id });
          if (isReferenced) {
            res.status(409).json({
              error: {
                code: ErrorCodes.CONFLICT,
                message: 'Category and slug are immutable once referenced by a service',
              },
            });
            return;
          }

          const slugConflict = await ServiceGroup.findOne({
            category: currentGroup.category,
            slug: updateData.slug,
            _id: mongoose.trusted({ $ne: id }),
          });
          if (slugConflict) {
            res.status(409).json({
              error: {
                code: ErrorCodes.CONFLICT,
                message: `Slug '${updateData.slug}' already exists in category '${currentGroup.category}'`,
              },
            });
            return;
          }
        }

        // Single atomic conditional update (D4: returnDocument: 'after')
        const updated = await ServiceGroup.findOneAndUpdate(
          { _id: id, revision: expectedRevision },
          {
            $set: updateData,
            $inc: { revision: 1 },
          },
          { returnDocument: 'after', runValidators: true },
        );

        if (!updated) {
          // Classification follow-up read
          const checkDoc = await ServiceGroup.findById(id);
          if (!checkDoc) {
            res.status(404).json({
              error: {
                code: ErrorCodes.NOT_FOUND,
                message: 'Service group not found',
              },
            });
            return;
          }
          res.status(409).json({
            error: {
              code: ErrorCodes.CONFLICT,
              message: 'Document has been modified',
            },
          });
          return;
        }

        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
        const changes = buildGroupAuditChanges(
          currentGroup.toObject() as unknown as Record<string, unknown>,
          updated.toObject() as unknown as Record<string, unknown>,
        );

        await logAuditEvent({
          actor: req.user!._id as Types.ObjectId,
          action: 'group.update',
          entityType: 'ServiceGroup',
          entityId: String(updated._id),
          changes,
          ipHash,
          userAgent: req.get('user-agent'),
        });

        void revalidationClient.revalidate(buildGroupRevalidationPaths());

        res.set('ETag', `"${updated.revision}"`);
        res.status(200).json({
          data: toAdminGroup(updated),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * DELETE /admin/groups/:id
   * Deletes a service group. Blocked with 409 if services reference it.
   */
  router.delete(
    '/:id',
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const paramResult = IdParamSchema.safeParse(req.params);
        if (!paramResult.success) {
          res.status(400).json({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: 'Invalid group id parameter',
              details: paramResult.error.format(),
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

        // Blocked with 409 while any service references it (D9)
        const isReferenced = await Service.exists({ group: id });
        if (isReferenced) {
          res.status(409).json({
            error: {
              code: ErrorCodes.CONFLICT,
              message: 'Cannot delete group while services reference it',
            },
          });
          return;
        }

        // Single atomic conditional delete
        const deleted = await ServiceGroup.findOneAndDelete({
          _id: id,
          revision: expectedRevision,
        });

        if (!deleted) {
          const checkDoc = await ServiceGroup.findById(id);
          if (!checkDoc) {
            res.status(404).json({
              error: {
                code: ErrorCodes.NOT_FOUND,
                message: 'Service group not found',
              },
            });
            return;
          }
          res.status(409).json({
            error: {
              code: ErrorCodes.CONFLICT,
              message: 'Document has been modified',
            },
          });
          return;
        }

        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

        await logAuditEvent({
          actor: req.user!._id as Types.ObjectId,
          action: 'group.delete',
          entityType: 'ServiceGroup',
          entityId: String(deleted._id),
          changes: [],
          ipHash,
          userAgent: req.get('user-agent'),
        });

        void revalidationClient.revalidate(buildGroupRevalidationPaths());

        res.status(200).json({ success: true });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
