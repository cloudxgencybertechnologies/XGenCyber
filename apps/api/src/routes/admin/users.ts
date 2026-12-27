import crypto from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import type { Types } from 'mongoose';
import {
  ErrorCodes,
  InviteUserRequestSchema,
  ResetMfaRequestSchema,
  UpdateUserStatusRequestSchema,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { User } from '../../models/User.js';
import { verifyPassword, DUMMY_ARGON2_HASH } from '../../lib/password.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { clearSessionCookie } from '../../lib/cookie.js';
import { revokeAllUserSessions } from '../../services/session.js';
import { requireAuth } from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import { logAuditEvent } from '../../services/audit.js';
import { toSafeUser } from '../../lib/mappers.js';
import { mailer } from '../../services/mailer.js';
import { logger } from '../../lib/logger.js';

export function createAdminUsersRouter(env: Env): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/users' });
  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);

  /**
   * GET /admin/users
   * Lists all administrative users (SEC-020, SEC-023).
   */
  router.get('/', requireAuth, async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const users = await User.find({}).sort({ createdAt: -1 });
      res.status(200).json({ users: users.map(toSafeUser) });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /admin/users/invite
   * Invites a new administrator. Requires currentPassword re-authentication (SEC-001, SEC-009, SEC-011).
   */
  router.post(
    '/invite',
    requireAuth,
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = InviteUserRequestSchema.safeParse(req.body);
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

        const { email, name, role, currentPassword } = parseResult.data;
        const currentUser = req.user!;
        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

        // 1. Re-authenticate current administrator
        const isCurrentValid = await verifyPassword(currentPassword, currentUser.passwordHash, rawIp);
        if (!isCurrentValid) {
          const currentFailures = (currentUser.failedPasswordReauthCount || 0) + 1;
          currentUser.failedPasswordReauthCount = currentFailures;

          if (currentFailures >= 3) {
            await req.session!.deleteOne();
            clearSessionCookie(res, env);
            await currentUser.save();

            await logAuditEvent({
              actor: currentUser._id as Types.ObjectId,
              action: 'auth.reauth_failed_max',
              entityType: 'User',
              entityId: String(currentUser._id),
              ipHash,
              userAgent: req.get('user-agent'),
            });

            res.status(401).json({
              error: {
                code: ErrorCodes.REAUTH_LIMIT_EXCEEDED,
                message: 'Too many incorrect password attempts. Session terminated.',
              },
            });
            return;
          }

          await currentUser.save();
          res.status(400).json({
            error: {
              code: ErrorCodes.INVALID_CURRENT_PASSWORD,
              message: 'Current password is incorrect',
            },
          });
          return;
        }

        // Reset reauth counter on success
        currentUser.failedPasswordReauthCount = 0;
        await currentUser.save();

        // 2. Check if user already exists
        const normalizedEmail = email.trim().toLowerCase();
        const existing = await User.findOne({ email: normalizedEmail });
        if (existing) {
          res.status(409).json({
            error: {
              code: ErrorCodes.CONFLICT,
              message: 'User with this email already exists',
            },
          });
          return;
        }

        // 3. Generate 256-bit one-time invite token (24h expiry)
        const inviteToken = crypto.randomBytes(32).toString('base64url');
        const tokenHash = crypto.createHash('sha256').update(inviteToken).digest('hex');
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

        const newUser = await User.create({
          email: normalizedEmail,
          name: name.trim(),
          role: role || 'admin',
          passwordHash: DUMMY_ARGON2_HASH,
          isActive: true,
          mfa: {
            enabled: false,
            secretEnc: null,
            lastAcceptedTimeStep: 0,
            recoveryCodeHashes: [],
            failedAttempts: 0,
          },
          invite: {
            tokenHash,
            expiresAt,
          },
          failedLoginCount: 0,
          failedPasswordReauthCount: 0,
          passwordChangedAt: new Date(),
        });

        // 4. Send invite email via mailer asynchronously (SEC-011)
        const inviteUrl = `${env.ADMIN_ORIGIN}/accept-invite?token=${inviteToken}`;
        void mailer
          .sendAdminInvite({
            to: normalizedEmail,
            name: newUser.name,
            inviteUrl,
          })
          .catch((err) => {
            if (env.NODE_ENV === 'test') {
              logger.error({ err, to: normalizedEmail }, 'Failed to dispatch admin invite email');
            } else {
              const errorDetails =
                err instanceof Error
                  ? { message: err.message, name: err.name }
                  : { message: String(err), name: 'Error' };
              logger.error(
                { err: errorDetails, recipientCount: 1 },
                'Failed to dispatch admin invite email',
              );
            }
          });

        // 5. Log audit event
        await logAuditEvent({
          actor: currentUser._id as Types.ObjectId,
          action: 'admin.user_invited',
          entityType: 'User',
          entityId: String(newUser._id),
          changes: [
            { field: 'email', to: newUser.email },
            { field: 'role', to: newUser.role },
          ],
          ipHash,
          userAgent: req.get('user-agent'),
        });

        res.status(201).json({
          success: true,
          user: toSafeUser(newUser),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /admin/users/:id/reset-mfa
   * Resets MFA for target user, revoking all of target user's sessions (SEC-003, SEC-007, SEC-009, SEC-011).
   * Requires currentPassword re-authentication.
   */
  router.post(
    '/:id/reset-mfa',
    requireAuth,
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = ResetMfaRequestSchema.safeParse(req.body);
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

        const { currentPassword } = parseResult.data;
        const currentUser = req.user!;
        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

        // 1. Re-authenticate current administrator
        const isCurrentValid = await verifyPassword(currentPassword, currentUser.passwordHash, rawIp);
        if (!isCurrentValid) {
          const currentFailures = (currentUser.failedPasswordReauthCount || 0) + 1;
          currentUser.failedPasswordReauthCount = currentFailures;

          if (currentFailures >= 3) {
            await req.session!.deleteOne();
            clearSessionCookie(res, env);
            await currentUser.save();

            await logAuditEvent({
              actor: currentUser._id as Types.ObjectId,
              action: 'auth.reauth_failed_max',
              entityType: 'User',
              entityId: String(currentUser._id),
              ipHash,
              userAgent: req.get('user-agent'),
            });

            res.status(401).json({
              error: {
                code: ErrorCodes.REAUTH_LIMIT_EXCEEDED,
                message: 'Too many incorrect password attempts. Session terminated.',
              },
            });
            return;
          }

          await currentUser.save();
          res.status(400).json({
            error: {
              code: ErrorCodes.INVALID_CURRENT_PASSWORD,
              message: 'Current password is incorrect',
            },
          });
          return;
        }

        currentUser.failedPasswordReauthCount = 0;
        await currentUser.save();

        // 2. Fetch target user
        const targetUserId = req.params.id;
        const targetUser = await User.findById(targetUserId);
        if (!targetUser) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'User not found',
            },
          });
          return;
        }

        // 3. Generate new enrollment token (1 hour expiry)
        const enrollmentToken = crypto.randomBytes(32).toString('base64url');
        const tokenHash = crypto.createHash('sha256').update(enrollmentToken).digest('hex');
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

        targetUser.mfa = {
          enabled: false,
          secretEnc: null,
          lastAcceptedTimeStep: 0,
          recoveryCodeHashes: [],
          failedAttempts: 0,
          lockedUntil: null,
        };
        targetUser.enrollment = {
          tokenHash,
          expiresAt,
          attempts: 0,
        };
        await targetUser.save();

        // 4. Revoke ALL active sessions for the target user (SEC-003, SEC-007)
        await revokeAllUserSessions(targetUser._id as Types.ObjectId);

        // 5. Send MFA reset alert email via mailer asynchronously (SEC-011)
        void mailer
          .sendMfaResetAlert({ targetEmail: targetUser.email })
          .catch((err) => {
            if (env.NODE_ENV === 'test') {
              logger.error({ err, to: targetUser.email }, 'Failed to dispatch MFA reset alert email');
            } else {
              const errorDetails =
                err instanceof Error
                  ? { message: err.message, name: err.name }
                  : { message: String(err), name: 'Error' };
              logger.error(
                { err: errorDetails, recipientCount: 1 },
                'Failed to dispatch MFA reset alert email',
              );
            }
          });

        // 6. Record audit log
        await logAuditEvent({
          actor: currentUser._id as Types.ObjectId,
          action: 'admin.mfa_reset',
          entityType: 'User',
          entityId: String(targetUser._id),
          ipHash,
          userAgent: req.get('user-agent'),
        });

        res.status(200).json({
          success: true,
          message: 'MFA reset successfully. User must enroll again.',
          enrollmentToken,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * PATCH /admin/users/:id
   * Updates user status (isActive). Deactivation revokes all active sessions (SEC-007, SEC-022).
   */
  router.patch(
    '/:id',
    requireAuth,
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = UpdateUserStatusRequestSchema.safeParse(req.body);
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

        const { isActive } = parseResult.data;
        const targetUserId = req.params.id;
        const currentUser = req.user!;
        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

        const targetUser = await User.findById(targetUserId);
        if (!targetUser) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'User not found',
            },
          });
          return;
        }

        // Self-deactivation guard (SEC-022)
        if (String(targetUser._id) === String(currentUser._id) && !isActive) {
          res.status(400).json({
            error: {
              code: ErrorCodes.FORBIDDEN,
              message: 'An administrator cannot deactivate their own account',
            },
          });
          return;
        }

        // Last active admin guard (SEC-022)
        if (targetUser.role === 'admin' && !isActive) {
          const activeAdminsCount = await User.countDocuments({ role: 'admin', isActive: true });
          if (activeAdminsCount <= 1) {
            res.status(409).json({
              error: {
                code: ErrorCodes.CONFLICT,
                message: 'Cannot deactivate the last active administrator',
              },
            });
            return;
          }
        }

        targetUser.isActive = isActive;
        await targetUser.save();

        // If deactivating, revoke all sessions immediately (SEC-007)
        if (!isActive) {
          await revokeAllUserSessions(targetUser._id as Types.ObjectId);
        }

        // Log audit event
        await logAuditEvent({
          actor: currentUser._id as Types.ObjectId,
          action: 'admin.user_status_updated',
          entityType: 'User',
          entityId: String(targetUser._id),
          changes: [{ field: 'isActive', to: isActive }],
          ipHash,
          userAgent: req.get('user-agent'),
        });

        res.status(200).json({
          success: true,
          user: toSafeUser(targetUser),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
