import { Router, type Request, type Response, type NextFunction } from 'express';
import mongoose, { type Types } from 'mongoose';
import {
  ErrorCodes,
  AdminServicesQuerySchema,
  CreateServiceSchema,
  UpdateServiceSchema,
  ServicePublishValidationSchema,
  ReorderServicesRequestSchema,
  IdParamSchema,
  parseIfMatch,
  type AdminServiceListItem,
  type AdminServiceDetail,
  type IconKey,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Service, type IService } from '../../models/Service.js';
import { ServiceGroup } from '../../models/ServiceGroup.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';
import { logAuditEvent, buildServiceAuditChanges } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { logger } from '../../lib/logger.js';
import {
  buildServiceRevalidationPaths,
  buildGroupRevalidationPaths,
  type RevalidationClient,
} from '../../services/revalidate.js';

function toAdminServiceListItem(doc: IService & { _id?: unknown; id?: unknown }): AdminServiceListItem {
  return {
    id: String(doc._id ?? doc.id),
    title: doc.title,
    slug: doc.slug,
    category: doc.category,
    group: String(doc.group),
    order: doc.order,
    status: doc.status,
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt) : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt) : undefined,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : undefined,
    revision: doc.revision ?? 0,
  };
}

function toAdminServiceDetail(doc: IService & { _id?: unknown; id?: unknown }): AdminServiceDetail {
  return {
    id: String(doc._id ?? doc.id),
    category: doc.category,
    title: doc.title,
    slug: doc.slug,
    group: String(doc.group),
    summary: doc.summary,
    overview: Array.isArray(doc.overview) ? doc.overview.map((o) => String(o)) : [],
    audience: Array.isArray(doc.audience)
      ? doc.audience.map((a) => ({
          title: String(a.title),
          text: String(a.text),
        }))
      : [],
    deliverables: Array.isArray(doc.deliverables)
      ? doc.deliverables.map((d: unknown) => {
          if (typeof d === 'object' && d !== null && 'title' in d) {
            const item = d as { title?: unknown; description?: unknown };
            return {
              title: String(item.title ?? ''),
              description: item.description ? String(item.description) : '',
            };
          }
          return String(d);
        })
      : [],
    processSteps: Array.isArray(doc.processSteps)
      ? doc.processSteps.map((p) => ({
          title: String(p.title),
          text: String(p.text),
        }))
      : [],
    standards: Array.isArray(doc.standards) ? doc.standards.map((s) => String(s)) : [],
    faqs: Array.isArray(doc.faqs)
      ? doc.faqs.map((f) => ({
          question: String(f.question),
          answer: String(f.answer),
        }))
      : [],
    iconKey: doc.iconKey as IconKey,
    relatedServices: Array.isArray(doc.relatedServices)
      ? doc.relatedServices.map((r) => String(r))
      : [],
    order: doc.order,
    seo: doc.seo
      ? {
          title: doc.seo.title,
          description: doc.seo.description,
        }
      : undefined,
    benefits: doc.benefits
      ? {
          intro: doc.benefits.intro,
          items: Array.isArray(doc.benefits.items)
            ? doc.benefits.items.map((b) => ({
                title: String(b.title),
                description: String(b.description),
              }))
            : [],
        }
      : undefined,
    methodology: Array.isArray(doc.methodology)
      ? doc.methodology.map((m) => ({
          name: String(m.name),
          description: String(m.description),
        }))
      : undefined,
    whyPartner: doc.whyPartner
      ? {
          intro: doc.whyPartner.intro,
          reasons: Array.isArray(doc.whyPartner.reasons)
            ? doc.whyPartner.reasons.map((r) => ({
                title: String(r.title),
                supportingLine: r.supportingLine ? String(r.supportingLine) : undefined,
              }))
            : [],
        }
      : undefined,
    status: doc.status,
    revision: doc.revision ?? 0,
    publishedAt: doc.publishedAt ? new Date(doc.publishedAt) : null,
    createdBy: doc.createdBy ? String(doc.createdBy) : undefined,
    updatedBy: doc.updatedBy ? String(doc.updatedBy) : undefined,
    createdAt: doc.createdAt ? new Date(doc.createdAt) : undefined,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : undefined,
  };
}

export function createAdminServicesRouter(env: Env, revalidationClient: RevalidationClient): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/services' });

  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const lenientLimiter = createLenientAuthRateLimiter({ env });

  router.use(lenientLimiter);
  router.use(requireAuth);

  /**
   * GET /admin/services
   * Lists services with filters (status, category, q) and pagination.
   */
  router.get('/', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parseResult = AdminServicesQuerySchema.safeParse(req.query);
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

      const { status, category, q, page = 1, limit = 200 } = parseResult.data;
      const effectiveLimit = Math.min(Math.max(limit, 1), 200);
      const effectivePage = Math.max(page, 1);
      const skip = (effectivePage - 1) * effectiveLimit;

      const filter: Record<string, unknown> = {};
      if (status) {
        filter.status = status;
      }
      if (category) {
        filter.category = category;
      }
      if (q) {
        const qLower = q.toLowerCase();
        // Substring search with $indexOfCP and $ifNull guard (D7).
        // Use $literal for the search string so '$' is treated as a literal and not a FieldPath.
        const searchTarget = { $literal: qLower };
        filter.$expr = mongoose.trusted({
          $or: [
            { $gte: [{ $indexOfCP: [{ $toLower: { $ifNull: ['$title', ''] } }, searchTarget] }, 0] },
            { $gte: [{ $indexOfCP: [{ $toLower: { $ifNull: ['$summary', ''] } }, searchTarget] }, 0] },
          ],
        });
      }

      const [services, total] = await Promise.all([
        Service.find(filter)
          .sort({ category: 1, order: 1, createdAt: -1 })
          .skip(skip)
          .limit(effectiveLimit)
          .lean(),
        Service.countDocuments(filter),
      ]);

      res.status(200).json({
        data: services.map((s) => toAdminServiceListItem(s as unknown as IService)),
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
   * POST /admin/services
   * Creates a new service in draft status. Revision starts at 0.
   */
  router.post(
    '/',
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = CreateServiceSchema.safeParse(req.body);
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

        const data = parseResult.data;

        // Group must exist and match category
        const groupDoc = await ServiceGroup.findById(data.group);
        if (!groupDoc || groupDoc.category !== data.category) {
          res.status(400).json({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: `Service group '${data.group}' does not belong to category '${data.category}'`,
            },
          });
          return;
        }

        // Validate relatedServices if provided
        if (data.relatedServices && data.relatedServices.length > 0) {
          const uniqueRelated = new Set(data.relatedServices);
          if (uniqueRelated.size !== data.relatedServices.length) {
            res.status(400).json({
              error: {
                code: ErrorCodes.VALIDATION_ERROR,
                message: 'relatedServices contains duplicate IDs',
              },
            });
            return;
          }

          const existingCount = await Service.countDocuments({
            _id: mongoose.trusted({ $in: data.relatedServices }),
          });
          if (existingCount !== data.relatedServices.length) {
            res.status(400).json({
              error: {
                code: ErrorCodes.VALIDATION_ERROR,
                message: 'One or more relatedServices IDs do not exist',
              },
            });
            return;
          }
        }

        // Slug uniqueness check
        const existingSlug = await Service.findOne({ slug: data.slug });
        if (existingSlug) {
          res.status(409).json({
            error: {
              code: ErrorCodes.CONFLICT,
              message: `Service slug '${data.slug}' already exists`,
            },
          });
          return;
        }

        const newService = await Service.create({
          ...data,
          status: 'draft',
          publishedAt: null,
          revision: 0,
          createdBy: req.user!._id as Types.ObjectId,
          updatedBy: req.user!._id as Types.ObjectId,
        });

        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

        await logAuditEvent({
          actor: req.user!._id as Types.ObjectId,
          action: 'service.create',
          entityType: 'Service',
          entityId: String(newService._id),
          changes: [
            { field: 'title', to: newService.title },
            { field: 'slug', to: newService.slug },
            { field: 'category', to: newService.category },
            { field: 'group', to: String(newService.group) },
            { field: 'iconKey', to: newService.iconKey },
            { field: 'order', to: newService.order },
            { field: 'status', to: newService.status },
          ],
          ipHash,
          userAgent: req.get('user-agent'),
        });

        res.set('ETag', '"0"');
        res.status(201).json({
          data: toAdminServiceDetail(newService),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * PATCH /admin/services/reorder
   * Bulk updates services order and groups. Declared BEFORE /:id per D8.
   */
  router.patch(
    '/reorder',
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = ReorderServicesRequestSchema.safeParse(req.body);
        if (!parseResult.success) {
          res.status(400).json({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: 'Invalid reorder request body',
              details: parseResult.error.format(),
            },
          });
          return;
        }

        const items = parseResult.data;
        if (items.length === 0) {
          res.status(200).json({ success: true });
          return;
        }

        // Validate all services exist
        const objectIds = items.map((i) => new mongoose.Types.ObjectId(i.id));
        const services = await Service.find({ _id: mongoose.trusted({ $in: objectIds }) });

        if (services.length !== items.length) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'One or more services to reorder were not found',
            },
          });
          return;
        }

        // Map for quick lookup
        const serviceMap = new Map<string, (typeof services)[0]>();
        for (const s of services) {
          serviceMap.set(String(s._id), s);
        }

        // If any target groups specified, validate existence and category match
        const groupIds = [
          ...new Set(
            items
              .filter((i) => i.group !== undefined)
              .map((i) => new mongoose.Types.ObjectId(i.group!)),
          ),
        ];

        if (groupIds.length > 0) {
          const groups = await ServiceGroup.find({ _id: mongoose.trusted({ $in: groupIds }) });
          const groupMap = new Map<string, (typeof groups)[0]>();
          for (const g of groups) {
            groupMap.set(String(g._id), g);
          }

          for (const item of items) {
            if (item.group) {
              const targetGroup = groupMap.get(item.group);
              const service = serviceMap.get(item.id);
              if (!targetGroup) {
                res.status(400).json({
                  error: {
                    code: ErrorCodes.VALIDATION_ERROR,
                    message: `Service group '${item.group}' not found`,
                  },
                });
                return;
              }
              if (targetGroup.category !== service?.category) {
                res.status(400).json({
                  error: {
                    code: ErrorCodes.VALIDATION_ERROR,
                    message: `Group '${item.group}' category '${targetGroup.category}' does not match service '${item.id}' category '${service?.category}'`,
                  },
                });
                return;
              }
            }
          }
        }

        // Build atomic bulkWrite operations using validated new mongoose.Types.ObjectId (D8)
        const bulkOps = items.map((item) => {
          const updateFields: Record<string, unknown> = {
            order: item.order,
            updatedBy: req.user!._id,
            updatedAt: new Date(),
          };
          if (item.group) {
            updateFields.group = new mongoose.Types.ObjectId(item.group);
          }
          return {
            updateOne: {
              filter: { _id: new mongoose.Types.ObjectId(item.id) },
              update: {
                $set: updateFields,
                $inc: { revision: 1 },
              },
            },
          };
        });

        const bulkResult = await Service.bulkWrite(bulkOps);

        if (bulkResult.matchedCount !== items.length) {
          logger.warn(
            { matchedCount: bulkResult.matchedCount, expectedCount: items.length },
            'Reorder bulkWrite matched count mismatch: a service changed during reorder',
          );
          res.status(409).json({
            error: {
              code: ErrorCodes.CONFLICT,
              message: 'A service changed during reorder',
            },
          });
          return;
        }

        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

        const auditChanges: Array<{ field: string; from?: unknown; to?: unknown }> = [];
        for (const item of items) {
          const service = serviceMap.get(item.id);
          auditChanges.push({
            field: `${item.id}.order`,
            from: service?.order,
            to: item.order,
          });
          if (item.group && service && String(service.group) !== item.group) {
            auditChanges.push({
              field: `${item.id}.group`,
              from: String(service.group),
              to: item.group,
            });
          }
        }

        await logAuditEvent({
          actor: req.user!._id as Types.ObjectId,
          action: 'service.reorder',
          entityType: 'Service',
          entityId: null,
          changes: auditChanges,
          ipHash,
          userAgent: req.get('user-agent'),
        });

        // If any touched service was published, trigger revalidation
        const hasPublished = services.some((s) => s.status === 'published');
        if (hasPublished) {
          void revalidationClient.revalidate(buildGroupRevalidationPaths());
        }

        res.status(200).json({ success: true });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * PATCH /admin/services/:id
   * Updates a service. Requires If-Match. Slug immutable once published.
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
              message: 'Invalid service id parameter',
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

        const parseResult = UpdateServiceSchema.safeParse(req.body);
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
        const currentService = await Service.findById(id);
        if (!currentService) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Service not found',
            },
          });
          return;
        }

        // Group validation if updated
        if (updateData.group) {
          const groupDoc = await ServiceGroup.findById(updateData.group);
          if (!groupDoc || groupDoc.category !== currentService.category) {
            res.status(400).json({
              error: {
                code: ErrorCodes.VALIDATION_ERROR,
                message: `Service group '${updateData.group}' does not belong to category '${currentService.category}'`,
              },
            });
            return;
          }
        }

        // relatedServices validation if updated
        if (updateData.relatedServices) {
          if (updateData.relatedServices.includes(id)) {
            res.status(400).json({
              error: {
                code: ErrorCodes.VALIDATION_ERROR,
                message: 'Service cannot reference itself in relatedServices',
              },
            });
            return;
          }

          const uniqueRelated = new Set(updateData.relatedServices);
          if (uniqueRelated.size !== updateData.relatedServices.length) {
            res.status(400).json({
              error: {
                code: ErrorCodes.VALIDATION_ERROR,
                message: 'relatedServices contains duplicate IDs',
              },
            });
            return;
          }

          const existingCount = await Service.countDocuments({
            _id: mongoose.trusted({ $in: updateData.relatedServices }),
          });
          if (existingCount !== updateData.relatedServices.length) {
            res.status(400).json({
              error: {
                code: ErrorCodes.VALIDATION_ERROR,
                message: 'One or more relatedServices IDs do not exist',
              },
            });
            return;
          }
        }

        // Slug immutability after publishedAt is set
        const updateFilter: Record<string, unknown> = {
          _id: id,
          revision: expectedRevision,
        };

        if (updateData.slug && updateData.slug !== currentService.slug) {
          if (currentService.publishedAt !== null) {
            res.status(409).json({
              error: {
                code: ErrorCodes.CONFLICT,
                message: 'Slug cannot be changed once service has been published',
              },
            });
            return;
          }

          const slugConflict = await Service.findOne({
            slug: updateData.slug,
            _id: mongoose.trusted({ $ne: id }),
          });
          if (slugConflict) {
            res.status(409).json({
              error: {
                code: ErrorCodes.CONFLICT,
                message: `Slug '${updateData.slug}' already exists`,
              },
            });
            return;
          }

          updateFilter.publishedAt = null;
        }

        // Atomic conditional update
        const updated = await Service.findOneAndUpdate(
          updateFilter,
          {
            $set: {
              ...updateData,
              updatedBy: req.user!._id,
            },
            $inc: { revision: 1 },
          },
          { returnDocument: 'after', runValidators: true },
        );

        if (!updated) {
          const checkDoc = await Service.findById(id);
          if (!checkDoc) {
            res.status(404).json({
              error: {
                code: ErrorCodes.NOT_FOUND,
                message: 'Service not found',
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
        const changes = buildServiceAuditChanges(
          currentService.toObject() as unknown as Record<string, unknown>,
          updated.toObject() as unknown as Record<string, unknown>,
        );

        await logAuditEvent({
          actor: req.user!._id as Types.ObjectId,
          action: 'service.update',
          entityType: 'Service',
          entityId: String(updated._id),
          changes,
          ipHash,
          userAgent: req.get('user-agent'),
        });

        if (updated.status === 'published') {
          void revalidationClient.revalidate(buildServiceRevalidationPaths(updated.slug));
        }

        res.set('ETag', `"${updated.revision}"`);
        res.status(200).json({
          data: toAdminServiceDetail(updated),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * DELETE /admin/services/:id
   * Deletes a draft service. Published services cannot be deleted (409).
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
              message: 'Invalid service id parameter',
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

        const currentService = await Service.findById(id);
        if (!currentService) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Service not found',
            },
          });
          return;
        }

        if (currentService.status === 'published') {
          res.status(409).json({
            error: {
              code: ErrorCodes.CONFLICT,
              message: 'Cannot delete a published service',
            },
          });
          return;
        }

        const deleted = await Service.findOneAndDelete({
          _id: id,
          revision: expectedRevision,
          status: 'draft',
        });

        if (!deleted) {
          const checkDoc = await Service.findById(id);
          if (!checkDoc) {
            res.status(404).json({
              error: {
                code: ErrorCodes.NOT_FOUND,
                message: 'Service not found',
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
          action: 'service.delete',
          entityType: 'Service',
          entityId: String(deleted._id),
          changes: [],
          ipHash,
          userAgent: req.get('user-agent'),
        });

        res.status(200).json({ success: true });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /admin/services/:id/publish
   * Validates readiness BEFORE writing, sets publishedAt on first publish, triggers revalidation.
   */
  router.post(
    '/:id/publish',
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const paramResult = IdParamSchema.safeParse(req.params);
        if (!paramResult.success) {
          res.status(400).json({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: 'Invalid service id parameter',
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

        const storedService = await Service.findById(id);
        if (!storedService) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Service not found',
            },
          });
          return;
        }

        // Validate publish readiness BEFORE writing (D5, ITEM F)
        const plainService = typeof storedService.toObject === 'function' ? storedService.toObject() : storedService;
        const readinessResult = ServicePublishValidationSchema.safeParse({
          summary: plainService.summary,
          overview: plainService.overview,
          group: String(plainService.group),
          iconKey: plainService.iconKey,
          benefits: plainService.benefits,
          methodology: plainService.methodology,
          whyPartner: plainService.whyPartner,
          deliverables: plainService.deliverables,
        });

        if (!readinessResult.success) {
          res.status(400).json({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: 'Service content is not ready for publishing',
              details: readinessResult.error.format(),
            },
          });
          return;
        }

        const updateSet: Record<string, unknown> = {
          status: 'published',
          updatedBy: req.user!._id,
        };

        if (storedService.publishedAt === null || storedService.publishedAt === undefined) {
          updateSet.publishedAt = new Date();
        }

        const updated = await Service.findOneAndUpdate(
          { _id: id, revision: expectedRevision, status: 'draft' },
          {
            $set: updateSet,
            $inc: { revision: 1 },
          },
          { returnDocument: 'after' },
        );

        if (!updated) {
          const checkDoc = await Service.findById(id);
          if (!checkDoc) {
            res.status(404).json({
              error: {
                code: ErrorCodes.NOT_FOUND,
                message: 'Service not found',
              },
            });
            return;
          }
          if (checkDoc.status === 'published') {
            res.status(409).json({
              error: {
                code: ErrorCodes.CONFLICT,
                message: 'Service is already published',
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
          action: 'service.publish',
          entityType: 'Service',
          entityId: String(updated._id),
          changes: [
            { field: 'status', from: storedService.status, to: updated.status },
          ],
          ipHash,
          userAgent: req.get('user-agent'),
        });

        void revalidationClient.revalidate(buildServiceRevalidationPaths(updated.slug));

        res.set('ETag', `"${updated.revision}"`);
        res.status(200).json({
          data: toAdminServiceDetail(updated),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /admin/services/:id/unpublish
   * Sets service to draft status and triggers revalidation.
   */
  router.post(
    '/:id/unpublish',
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const paramResult = IdParamSchema.safeParse(req.params);
        if (!paramResult.success) {
          res.status(400).json({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: 'Invalid service id parameter',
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

        const storedService = await Service.findById(id);
        if (!storedService) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Service not found',
            },
          });
          return;
        }

        const updated = await Service.findOneAndUpdate(
          { _id: id, revision: expectedRevision, status: 'published' },
          {
            $set: {
              status: 'draft',
              updatedBy: req.user!._id,
            },
            $inc: { revision: 1 },
          },
          { returnDocument: 'after' },
        );

        if (!updated) {
          const checkDoc = await Service.findById(id);
          if (!checkDoc) {
            res.status(404).json({
              error: {
                code: ErrorCodes.NOT_FOUND,
                message: 'Service not found',
              },
            });
            return;
          }
          if (checkDoc.status === 'draft') {
            res.status(409).json({
              error: {
                code: ErrorCodes.CONFLICT,
                message: 'Service is already a draft',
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
          action: 'service.unpublish',
          entityType: 'Service',
          entityId: String(updated._id),
          changes: [
            { field: 'status', from: storedService.status, to: updated.status },
          ],
          ipHash,
          userAgent: req.get('user-agent'),
        });

        void revalidationClient.revalidate(buildServiceRevalidationPaths(updated.slug));

        res.set('ETag', `"${updated.revision}"`);
        res.status(200).json({
          data: toAdminServiceDetail(updated),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * GET /admin/services/:id
   * Returns a single service with its ETag concurrency header.
   */
  router.get('/:id', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid service id parameter',
            details: paramResult.error.format(),
          },
        });
        return;
      }

      const { id } = paramResult.data;
      const service = await Service.findById(id).lean();

      if (!service) {
        res.status(404).json({
          error: {
            code: ErrorCodes.NOT_FOUND,
            message: 'Service not found',
          },
        });
        return;
      }

      const revision = service.revision ?? 0;
      res.set('ETag', `"${revision}"`);
      res.status(200).json({
        data: toAdminServiceDetail(service as unknown as IService),
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
