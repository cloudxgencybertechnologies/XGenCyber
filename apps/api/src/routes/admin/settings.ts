import { Router, type Request, type Response, type NextFunction } from 'express';
import {
  ErrorCodes,
  SettingKeySchema,
  getSettingSchema,
  parseIfMatch,
  type SettingKey,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import type { Types } from 'mongoose';
import { Setting } from '../../models/Setting.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { createLenientAuthRateLimiter } from '../../middleware/rateLimiter.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { logger } from '../../lib/logger.js';
import {
  buildSettingRevalidationPaths,
  type RevalidationClient,
} from '../../services/revalidate.js';
import { toAdminSetting } from '../../lib/mappers.js';

export function createAdminSettingsRouter(
  env: Env,
  revalidationClient: RevalidationClient,
): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/settings' });

  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const lenientLimiter = createLenientAuthRateLimiter({ env });

  router.use(lenientLimiter);
  router.use(requireAuth);

  /**
   * GET /admin/settings
   * Returns all stored settings as a map: { data: Record<SettingKey, unknown> }
   * Stored values are parsed with their respective schemas.
   * If a stored value is invalid, it is omitted and logged, never failing the request (D2).
   */
  router.get('/', async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const docs = await Setting.find({}).lean();
      const result: Record<string, unknown> = {};

      for (const doc of docs) {
        const schema = getSettingSchema(doc.key);
        if (!schema) {
          logger.warn({ key: doc.key }, 'Omitting stored setting with unknown schema');
          continue;
        }
        const parsed = schema.safeParse(doc.value);
        if (!parsed.success) {
          logger.warn(
            { key: doc.key, errors: parsed.error.format() },
            'Omitting stored setting with invalid value schema',
          );
          continue;
        }
        result[doc.key] = parsed.data;
      }

      res.status(200).json({ data: result });
    } catch (err) {
      next(err);
    }
  });

  /**
   * GET /admin/settings/:key
   * Returns single setting with ETag header.
   */
  router.get('/:key', async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const keyParamResult = SettingKeySchema.safeParse(req.params.key);
      if (!keyParamResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid setting key',
          },
        });
        return;
      }

      const key = keyParamResult.data;
      const doc = await Setting.findOne({ key });
      if (!doc) {
        res.status(404).json({
          error: {
            code: ErrorCodes.NOT_FOUND,
            message: 'Setting not found',
          },
        });
        return;
      }

      const schema = getSettingSchema(key);
      if (!schema) {
        res.status(404).json({
          error: {
            code: ErrorCodes.NOT_FOUND,
            message: 'Setting schema not found',
          },
        });
        return;
      }

      const parsed = schema.safeParse(doc.value);
      if (!parsed.success) {
        res.setHeader('ETag', `"${doc.revision}"`);
        res.status(200).json({
          data: {
            key: doc.key,
            value: doc.value,
            revision: doc.revision,
            corrupted: true,
          },
        });
        return;
      }

      res.setHeader('ETag', `"${doc.revision}"`);
      res.status(200).json({ data: toAdminSetting(doc) });
    } catch (err) {
      next(err);
    }
  });

  /**
   * PUT /admin/settings/:key
   * Upserts or conditionally updates a setting (D2).
   * If exists: requires If-Match header, replaces whole value, increments revision.
   * If missing: If-Match may be omitted or "0", creates revision 0. Race returns 409. If-Match > 0 -> 404.
   * Rejects key/revision in body.
   */
  router.put('/:key', requireCsrfToken, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const keyParamResult = SettingKeySchema.safeParse(req.params.key);
      if (!keyParamResult.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid setting key',
          },
        });
        return;
      }

      const key = keyParamResult.data as SettingKey;

      if (req.body && typeof req.body === 'object' && ('key' in req.body || 'revision' in req.body)) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Request body must not contain key or revision',
          },
        });
        return;
      }

      const schema = getSettingSchema(key);
      if (!schema) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: `No validation schema found for key '${key}'`,
          },
        });
        return;
      }

      const parsedBody = schema.safeParse(req.body);
      if (!parsedBody.success) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid setting value',
            details: parsedBody.error.format(),
          },
        });
        return;
      }

      const validValue = parsedBody.data;
      const existing = await Setting.findOne({ key });

      if (existing) {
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

        const updated = await Setting.findOneAndUpdate(
          { key, revision: expectedRevision },
          {
            $set: { value: validValue },
            $inc: { revision: 1 },
          },
          { returnDocument: 'after', runValidators: true },
        );

        if (!updated) {
          const check = await Setting.findOne({ key });
          if (!check) {
            res.status(404).json({
              error: {
                code: ErrorCodes.NOT_FOUND,
                message: 'Setting not found',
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
          action: 'setting.update',
          entityType: 'Setting',
          entityId: updated.key,
          actor: req.user!._id as Types.ObjectId,
          changes: [{ field: 'value' }],
          ipHash,
          userAgent: req.headers['user-agent'],
        });

        const paths = buildSettingRevalidationPaths(key);
        if (paths.length > 0) {
          void revalidationClient.revalidate(paths);
        }

        res.setHeader('ETag', `"${updated.revision}"`);
        res.status(200).json({ data: toAdminSetting(updated) });
        return;
      } else {
        // Document does not exist yet
        const ifMatch = req.headers['if-match'];
        if (ifMatch !== undefined) {
          const expectedRevision = parseIfMatch(ifMatch);
          if (expectedRevision === null) {
            res.status(428).json({
              error: {
                code: ErrorCodes.PRECONDITION_REQUIRED,
                message: 'If-Match header is malformed',
              },
            });
            return;
          }
          if (expectedRevision > 0) {
            res.status(404).json({
              error: {
                code: ErrorCodes.NOT_FOUND,
                message: 'Setting not found',
              },
            });
            return;
          }
        }

        try {
          const created = await Setting.create({
            key,
            value: validValue,
            revision: 0,
          });

          const rawIp = getClientIp(req);
          const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

          await logAuditEvent({
            action: 'setting.create',
            entityType: 'Setting',
            entityId: created.key,
            actor: req.user!._id as Types.ObjectId,
            changes: [{ field: 'value' }],
            ipHash,
            userAgent: req.headers['user-agent'],
          });

          const paths = buildSettingRevalidationPaths(key);
          if (paths.length > 0) {
            void revalidationClient.revalidate(paths);
          }

          res.setHeader('ETag', `"${created.revision}"`);
          res.status(201).json({ data: toAdminSetting(created) });
          return;
        } catch (createErr: unknown) {
          if (
            typeof createErr === 'object' &&
            createErr !== null &&
            'code' in createErr &&
            (createErr as { code: unknown }).code === 11000
          ) {
            res.status(409).json({
              error: {
                code: ErrorCodes.CONFLICT,
                message: 'Setting was created concurrently',
              },
            });
            return;
          }
          throw createErr;
        }
      }
    } catch (err) {
      next(err);
    }
  });

  return router;
}
