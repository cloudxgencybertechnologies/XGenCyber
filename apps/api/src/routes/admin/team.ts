import { Router, type Request, type Response, type NextFunction } from 'express';
import type { Types } from 'mongoose';
import {
  ErrorCodes,
  IdParamSchema,
  CreateTeamMemberSchema,
  UpdateTeamMemberSchema,
  parseIfMatch,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { TeamMember } from '../../models/TeamMember.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import {
  buildTeamRevalidationPaths,
  type RevalidationClient,
} from '../../services/revalidate.js';
import { deriveTeamInitials, toAdminTeamMember } from '../../lib/mappers.js';

export function createAdminTeamRouter(
  env: Env,
  revalidationClient: RevalidationClient,
): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/team' });

  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const lenientLimiter = createLenientAuthRateLimiter({ env });

  router.use(lenientLimiter);
  router.use(requireAuth);

  /**
   * GET /admin/team
   * Returns list of team members sorted by order.
   */
  router.get('/', async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const members = await TeamMember.find({}).sort({ order: 1, createdAt: 1 });
      res.status(200).json({
        data: members.map((m) => toAdminTeamMember(m)),
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /admin/team
   * Creates a team member. Initials are derived server-side.
   * Starts with revision 0.
   */
  router.post('/', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parseResult = CreateTeamMemberSchema.safeParse(req.body);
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
      const initials = deriveTeamInitials(input.name);

      const created = await TeamMember.create({
        ...input,
        initials,
        revision: 0,
      });

      const rawIp = getClientIp(req);
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

      await logAuditEvent({
        action: 'team.create',
        entityType: 'TeamMember',
        entityId: String(created._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [
          { field: 'name', to: created.name },
          { field: 'roleTitle', to: created.roleTitle },
          { field: 'status', to: created.status },
          { field: 'order', to: created.order },
        ],
        ipHash,
        userAgent: req.get('user-agent'),
      });

      void revalidationClient.revalidate(buildTeamRevalidationPaths());

      res.setHeader('ETag', `"${created.revision}"`);
      res.status(201).json({
        data: toAdminTeamMember(created),
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * PATCH /admin/team/:id
   * Conditionally updates a team member with If-Match check.
   */
  router.patch('/:id', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid team member ID',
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

      const parseResult = UpdateTeamMemberSchema.safeParse(req.body);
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

      const updateData: Record<string, unknown> = { ...parseResult.data };
      if (typeof parseResult.data.name === 'string') {
        updateData.initials = deriveTeamInitials(parseResult.data.name);
      }

      const currentDoc = await TeamMember.findById(id);
      if (!currentDoc) {
        res.status(404).json({
          error: {
            code: ErrorCodes.NOT_FOUND,
            message: 'Team member not found',
          },
        });
        return;
      }

      const updated = await TeamMember.findOneAndUpdate(
        { _id: id, revision: expectedRevision },
        {
          $set: updateData,
          $inc: { revision: 1 },
        },
        { returnDocument: 'after', runValidators: true },
      );

      if (!updated) {
        const checkDoc = await TeamMember.findById(id);
        if (!checkDoc) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Team member not found',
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
        action: 'team.update',
        entityType: 'TeamMember',
        entityId: String(updated._id),
        actor: req.user!._id as Types.ObjectId,
        changes,
        ipHash,
        userAgent: req.get('user-agent'),
      });

      void revalidationClient.revalidate(buildTeamRevalidationPaths());

      res.setHeader('ETag', `"${updated.revision}"`);
      res.status(200).json({
        data: toAdminTeamMember(updated),
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * DELETE /admin/team/:id
   * Conditionally deletes a team member with If-Match check.
   */
  router.delete('/:id', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const paramResult = IdParamSchema.safeParse(req.params);
      if (!paramResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid team member ID',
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

      const deleted = await TeamMember.findOneAndDelete({
        _id: id,
        revision: expectedRevision,
      });

      if (!deleted) {
        const checkDoc = await TeamMember.findById(id);
        if (!checkDoc) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Team member not found',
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
        action: 'team.delete',
        entityType: 'TeamMember',
        entityId: String(deleted._id),
        actor: req.user!._id as Types.ObjectId,
        changes: [],
        ipHash,
        userAgent: req.get('user-agent'),
      });

      void revalidationClient.revalidate(buildTeamRevalidationPaths());

      res.status(200).json({ success: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
