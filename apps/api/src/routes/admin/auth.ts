import crypto from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import mongoose, { type Types } from 'mongoose';
import {
  ErrorCodes,
  EmailSchema,
  ChangePasswordRequestSchema,
  SafeUserSchema,
  MfaVerifyRequestSchema,
  MfaEnrollInitiateRequestSchema,
  MfaEnrollConfirmRequestSchema,
  AcceptInviteRequestSchema,
  normalizeRecoveryCode,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { User } from '../../models/User.js';
import {
  verifyPassword,
  hashPassword,
  validatePasswordAgainstPolicy,
  DUMMY_ARGON2_HASH,
} from '../../lib/password.js';
import {
  hashIp,
  encryptAes256Gcm,
  decryptAes256Gcm,
} from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import * as mfaLib from '../../lib/mfa.js';
import { setSessionCookie, clearSessionCookie } from '../../lib/cookie.js';
import {
  computeThrottleKey,
  getIpSubnet,
  checkLockout,
  recordFailedAttempt,
  recordEmailFailureAndCheckCeiling,
  clearThrottle,
} from '../../services/throttle.js';
import {
  createSession,
  regenerateSessionToken,
  promoteSessionToAuthenticated,
  listUserSessions,
  revokeSessionByPublicId,
  revokeOtherUserSessions,
  computeCsrfToken,
  PENDING_MFA_LIFETIME_MS,
} from '../../services/session.js';
import {
  requireAuth,
  requirePendingMfa,
  requirePendingEnrollment,
  requireAnySession,
} from '../../middleware/auth.js';
import { createCsrfMiddleware } from '../../middleware/csrf.js';
import {
  createStrictAuthRateLimiter,
  createLenientAuthRateLimiter,
} from '../../middleware/rateLimiter.js';
import { logAuditEvent } from '../../services/audit.js';
import { toSafeUser } from '../../lib/mappers.js';
import { mailer } from '../../services/mailer.js';
import { logger } from '../../lib/logger.js';

export function createAdminAuthRouter(env: Env): Router {
  const router = Router();
  Object.assign(router, { mountpath: '/api/v1/admin/auth' });
  const requireCsrfToken = createCsrfMiddleware(env.SESSION_SECRET);
  const strictAuthLimiter = createStrictAuthRateLimiter({ env });
  const lenientAuthLimiter = createLenientAuthRateLimiter({ env });

  /**
   * POST /admin/auth/login
   * Unauthenticated entry point. Returns generic error on failures.
   * IP rate limited BEFORE queue (SEC-002, SEC-006).
   * Lockout checked BEFORE password verification (Correction 1, SEC-005, SEC-006).
   */
  router.post('/login', strictAuthLimiter, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const rawEmail = body.email;
      const rawPassword = body.password;
      const hasExtraKeys = Object.keys(body).some((k) => k !== 'email' && k !== 'password');
      if (
        typeof rawEmail !== 'string' ||
        typeof rawPassword !== 'string' ||
        hasExtraKeys ||
        rawEmail.length === 0 ||
        rawEmail.length > 254 ||
        rawPassword.length === 0 ||
        rawPassword.length > 128
      ) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid request body',
          },
        });
        return;
      }

      const emailCheck = EmailSchema.safeParse(rawEmail);
      const wellFormedEmail = emailCheck.success;
      const normalizedEmail = emailCheck.success ? emailCheck.data : rawEmail.trim().toLowerCase();
      const user = wellFormedEmail ? await User.findOne({ email: normalizedEmail }) : null;

      const rawIp = getClientIp(req);
      let subnet: string;
      try {
        subnet = getIpSubnet(rawIp);
      } catch {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: 'Invalid request',
          },
        });
        return;
      }
      const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
      const userAgent = req.get('user-agent') || '';

      const subnetKey = computeThrottleKey('subnet', `${normalizedEmail}/${subnet}`, env.THROTTLE_SALT);
      const ipKey = computeThrottleKey('ip', rawIp, env.THROTTLE_SALT);
      const emailHmac = computeThrottleKey('email', normalizedEmail, env.THROTTLE_SALT);

      // 1. Check lockout BEFORE password verification
      const subnetLock = await checkLockout(subnetKey);
      const ipLock = await checkLockout(ipKey);

      if (subnetLock.locked || ipLock.locked) {
        const lockExpiry = subnetLock.lockedUntil ?? ipLock.lockedUntil ?? new Date(Date.now() + 60000);
        const retryAfterSec = Math.max(1, Math.ceil((lockExpiry.getTime() - Date.now()) / 1000));
        res.set('Retry-After', String(retryAfterSec));
        res.status(429).json({
          error: {
            code: ErrorCodes.RATE_LIMITED,
            message: 'Too many failed login attempts. Please try again later.',
          },
        });
        return;
      }

      // 3. Password verification with equalized timing and per-IP in-flight concurrency isolation (SEC-002, SEC-005)
      // Unenrolled accounts cannot use normal login
      let isValidPassword = false;
      if (user && user.isActive && user.mfa?.enabled) {
        isValidPassword = await verifyPassword(rawPassword, user.passwordHash, rawIp);
      } else {
        // Unknown, inactive, or unenrolled account: execute dummy hash to prevent timing side-channel
        await verifyPassword(rawPassword, DUMMY_ARGON2_HASH, rawIp);
        isValidPassword = false;
      }

      if (!isValidPassword) {
        // Increment throttle attempts atomically on failure
        const subnetResult = await recordFailedAttempt(subnetKey, new Date(), emailHmac);
        await recordFailedAttempt(ipKey, new Date(), emailHmac);
        // Check global 10 failures/hr alert ceiling for email (SEC-006, SEC-011)
        const { alertTriggered } = await recordEmailFailureAndCheckCeiling(emailHmac, {
          now: new Date(),
          accountIsActive: !!(user && user.isActive),
        });

        if (alertTriggered && user) {
          void mailer
            .sendFailedLoginCeilingAlert({ targetEmail: user.email })
            .catch((err) => {
              logger.error({ err }, 'Failed to dispatch failed login ceiling alert email');
            });
        }

        // Audit policy: log only on first failure per window or when lockout triggered
        if (user && subnetResult.isFirstFailure) {
          await logAuditEvent({
            actor: user._id as Types.ObjectId,
            action: 'auth.login_failure',
            entityType: 'User',
            entityId: String(user._id),
            ipHash,
            userAgent,
          });
        }
        if (user && subnetResult.didTransitionToLocked) {
          await logAuditEvent({
            actor: user._id as Types.ObjectId,
            action: 'auth.lockout',
            entityType: 'User',
            entityId: String(user._id),
            ipHash,
            userAgent,
          });
        }

        res.status(401).json({
          error: {
            code: ErrorCodes.INVALID_CREDENTIALS,
            message: 'Invalid email or password',
          },
        });
        return;
      }

      // 4. Successful password check: clear subnet throttle
      await clearThrottle(subnetKey);

      // 5. Create temporary pending_mfa session (5 minutes lifetime)
      const { sessionToken } = await createSession({
        userId: user!._id as Types.ObjectId,
        stage: 'pending_mfa',
        ipHash,
        userAgent,
      });

      // Set cookie
      setSessionCookie(res, sessionToken, env, PENDING_MFA_LIFETIME_MS);

      res.status(200).json({
        stage: 'pending_mfa',
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /admin/auth/mfa/enroll/initiate
   * Validates email, password, and one-time enrollment token together (SEC-001, SEC-003).
   * Does not consume token yet; allows up to 5 attempts. Establishes pending_enrollment session (10m).
   */
  router.post(
    '/mfa/enroll/initiate',
    strictAuthLimiter,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = MfaEnrollInitiateRequestSchema.safeParse(req.body);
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

        const { email, password, enrollmentToken } = parseResult.data;
        const normalizedEmail = email.trim().toLowerCase();
        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
        const userAgent = req.get('user-agent') || '';

        const user = await User.findOne({ email: normalizedEmail });
        const tokenHash = crypto.createHash('sha256').update(enrollmentToken).digest('hex');

        // Timing equalization: if user does not exist or already enrolled, run dummy hash
        if (!user || !user.isActive || user.mfa?.enabled) {
          await verifyPassword(password, DUMMY_ARGON2_HASH, rawIp);
          res.status(401).json({
            error: {
              code: ErrorCodes.INVALID_CREDENTIALS,
              message: 'Invalid enrollment credentials',
            },
          });
          return;
        }

        const isPasswordValid = await verifyPassword(password, user.passwordHash, rawIp);
        if (!isPasswordValid) {
          res.status(401).json({
            error: {
              code: ErrorCodes.INVALID_CREDENTIALS,
              message: 'Invalid enrollment credentials',
            },
          });
          return;
        }

        // Validate enrollment token and expiry
        const now = new Date();
        const enrollment = user.enrollment;
        const isTokenValid =
          enrollment?.tokenHash === tokenHash &&
          enrollment?.expiresAt != null &&
          enrollment.expiresAt > now &&
          (enrollment.attempts || 0) < 5;

        if (!isTokenValid) {
          // Increment enrollment attempts on token mismatch
          await User.updateOne({ _id: user._id }, { $inc: { 'enrollment.attempts': 1 } });
          res.status(401).json({
            error: {
              code: ErrorCodes.INVALID_CREDENTIALS,
              message: 'Invalid or expired enrollment token',
            },
          });
          return;
        }

        // Create temporary pending_enrollment session (10 minutes lifetime)
        const { sessionToken } = await createSession({
          userId: user._id as Types.ObjectId,
          stage: 'pending_enrollment',
          ipHash,
          userAgent,
        });

        setSessionCookie(res, sessionToken, env, 10 * 60 * 1000);

        res.status(200).json({
          stage: 'pending_enrollment',
          mfaEnrollmentRequired: true,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /admin/auth/mfa/enroll/start
   * Pending-enrollment session only. Generates TOTP secret, encrypts with AES-256-GCM (AAD = userId)
   * in session.pendingEnrollmentSecretEnc. Returns { otpauthUri, secret } (SEC-004).
   */
  router.post(
    '/mfa/enroll/start',
    strictAuthLimiter,
    requirePendingEnrollment,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const user = req.user!;
        const session = req.session!;

        const secret = mfaLib.generateTotpSecret();
        const otpauthUri = mfaLib.generateOtpauthUri(secret, user.email);

        // Encrypt secret with AES-256-GCM (AAD = userId)
        const secretEnc = encryptAes256Gcm(secret, env.MFA_ENCRYPTION_KEY, String(user._id));

        session.pendingEnrollmentSecretEnc = secretEnc;
        await session.save();

        res.status(200).json({
          secret,
          otpauthUri,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /admin/auth/mfa/enroll/confirm
   * Body {code}. Verifies TOTP code against pending secret. Atomically consumes enrollment token.
   * Saves encrypted secret on user, marks mfa.enabled=true, sets mfa.lastAcceptedTimeStep.
   * Generates 10 recovery codes (16 Crockford Base32 characters formatted XXXX-XXXX-XXXX-XXXX).
   * Promotes session to authenticated, regenerates session ID, returns {recoveryCodes} (SEC-003).
   */
  router.post(
    '/mfa/enroll/confirm',
    strictAuthLimiter,
    requirePendingEnrollment,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = MfaEnrollConfirmRequestSchema.safeParse(req.body);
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

        const { code } = parseResult.data;
        const user = req.user!;
        const session = req.session!;

        if (!session.pendingEnrollmentSecretEnc) {
          res.status(400).json({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: 'MFA enrollment not initiated. Call /mfa/enroll/start first.',
            },
          });
          return;
        }

        // Decrypt pending secret
        const secret = decryptAes256Gcm(
          session.pendingEnrollmentSecretEnc,
          env.MFA_ENCRYPTION_KEY,
          String(user._id),
        );

        // Verify code
        const verifyResult = mfaLib.verifyTotp(secret, code);
        if (!verifyResult.valid) {
          res.status(400).json({
            error: {
              code: ErrorCodes.INVALID_CREDENTIALS,
              message: 'Invalid MFA verification code',
            },
          });
          return;
        }

        const confirmedTimeStep = verifyResult.timeStep || Math.floor(Date.now() / 1000 / 30);

        // Generate 10 Crockford Base32 recovery codes (80 bits entropy)
        const recoveryCodes = mfaLib.generateRecoveryCodes(10);
        const formattedCodes = recoveryCodes.map((rc) => rc.formatted);
        const recoveryCodeHashes = recoveryCodes.map((rc) =>
          mfaLib.hashRecoveryCode(rc.raw, env.RECOVERY_CODE_HMAC_KEY),
        );

        // Atomically consume enrollment token and update user
        const updatedUser = await User.findOneAndUpdate(
          { _id: user._id },
          {
            $set: {
              'mfa.enabled': true,
              'mfa.secretEnc': session.pendingEnrollmentSecretEnc,
              'mfa.lastAcceptedTimeStep': confirmedTimeStep,
              'mfa.recoveryCodeHashes': recoveryCodeHashes,
              'mfa.failedAttempts': 0,
              'mfa.lockedUntil': null,
              lastLoginAt: new Date(),
            },
            $unset: {
              enrollment: 1, // Consumed atomically
            },
          },
          { returnDocument: 'after' },
        );

        if (!updatedUser) {
          res.status(500).json({
            error: {
              code: ErrorCodes.INTERNAL,
              message: 'Failed to update MFA settings',
            },
          });
          return;
        }

        // Promote session to authenticated and regenerate session ID (SEC-007)
        const newSessionToken = await promoteSessionToAuthenticated(session);
        setSessionCookie(res, newSessionToken, env);

        // Audit log entry
        await logAuditEvent({
          actor: user._id as Types.ObjectId,
          action: 'auth.mfa_enrolled',
          entityType: 'User',
          entityId: String(user._id),
          ipHash: hashIp(getClientIp(req), env.IP_HASH_SALT),
          userAgent: req.get('user-agent'),
        });

        res.status(200).json({
          success: true,
          recoveryCodes: formattedCodes,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /admin/auth/mfa/verify
   * Pending-mfa session only. Body {code} (6-digit TOTP or 16-char Crockford recovery code).
   * Replay protected with conditional write on lastAcceptedTimeStep ($or [0, {$lt: step}]).
   * Atomic consumption of recovery code via $pull; alert email on use.
   * Per-user atomic failure counter across sessions with progressive delay (SEC-003, SEC-011).
   */
  router.post(
    '/mfa/verify',
    strictAuthLimiter,
    requirePendingMfa,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = MfaVerifyRequestSchema.safeParse(req.body);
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

        const { code } = parseResult.data;
        const user = req.user!;
        const session = req.session!;
        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
        const userAgent = req.get('user-agent') || '';
        const now = new Date();

        // (i) If account is currently locked, respond 429 with Retry-After WITHOUT incrementing and WITHOUT extending lock
        const currentUser = await User.findById(user._id);
        if (currentUser?.mfa?.lockedUntil && currentUser.mfa.lockedUntil > now) {
          const retryAfterSec = Math.max(
            1,
            Math.ceil((currentUser.mfa.lockedUntil.getTime() - now.getTime()) / 1000),
          );
          res.set('Retry-After', String(retryAfterSec));
          res.status(429).json({
            error: {
              code: ErrorCodes.RATE_LIMITED,
              message: 'Too many failed MFA verification attempts. Please try again later.',
            },
          });
          return;
        }

        // 1. Reserve attempt per session (SEC-003)
        // If mfaAttempts < 5 (or doesn't exist), increment it. Otherwise, return null.
        const SessionModel = mongoose.model('Session');
        const updatedSession = await SessionModel.findOneAndUpdate(
          {
            _id: session._id,
            $or: [{ mfaAttempts: mongoose.trusted({ $lt: 5 }) }, { mfaAttempts: null }],
          },
          { $inc: { mfaAttempts: 1 } },
          { returnDocument: 'after' },
        );

        if (!updatedSession) {
          await session.deleteOne();
          clearSessionCookie(res, env);
          await logAuditEvent({
            actor: user._id as Types.ObjectId,
            action: 'auth.mfa_failed_max',
            entityType: 'User',
            entityId: String(user._id),
            ipHash,
            userAgent,
          });
          res.status(401).json({
            error: {
              code: ErrorCodes.INVALID_CREDENTIALS,
              message: 'Maximum MFA attempts exceeded for this session. Session terminated.',
            },
          });
          return;
        }

        // 2. Reserve attempt per user across sessions (SEC-003)
        // Pipeline update to conditionally increment and compute lockedUntil
        const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
        const updatedUserRaw = await User.findOneAndUpdate(
          {
            _id: user._id,
            $or: [
              { 'mfa.lockedUntil': null },
              { 'mfa.lockedUntil': mongoose.trusted({ $lte: now }) },
            ],
          },
          [
            {
              $set: {
                'mfa.failedAttempts': {
                  $cond: {
                    if: {
                      $or: [
                        { $eq: [{ $ifNull: ['$mfa.lastFailureAt', null] }, null] },
                        { $lt: ['$mfa.lastFailureAt', oneHourAgo] },
                      ],
                    },
                    then: 1,
                    else: { $add: [{ $ifNull: ['$mfa.failedAttempts', 0] }, 1] },
                  },
                },
                'mfa.lastFailureAt': now,
              },
            },
            {
              $set: {
                'mfa.lockedUntil': {
                  $switch: {
                    branches: [
                      {
                        case: { $eq: ['$mfa.failedAttempts', 3] },
                        then: new Date(now.getTime() + 1 * 60 * 1000),
                      },
                      {
                        case: { $eq: ['$mfa.failedAttempts', 4] },
                        then: new Date(now.getTime() + 2 * 60 * 1000),
                      },
                      {
                        case: { $eq: ['$mfa.failedAttempts', 5] },
                        then: new Date(now.getTime() + 5 * 60 * 1000),
                      },
                      {
                        case: { $gte: ['$mfa.failedAttempts', 6] },
                        then: new Date(now.getTime() + 15 * 60 * 1000),
                      },
                    ],
                    default: null,
                  },
                },
              },
            },
          ],
          { returnDocument: 'after', updatePipeline: true },
        );

        if (!updatedUserRaw) {
          const lockedUser = await User.findById(user._id);
          if (lockedUser?.mfa?.lockedUntil && lockedUser.mfa.lockedUntil > now) {
            const retryAfterSec = Math.max(
              1,
              Math.ceil((lockedUser.mfa.lockedUntil.getTime() - now.getTime()) / 1000),
            );
            res.set('Retry-After', String(retryAfterSec));
            res.status(429).json({
              error: {
                code: ErrorCodes.RATE_LIMITED,
                message: 'Too many failed MFA verification attempts. Please try again later.',
              },
            });
            return;
          }
          res.status(401).json({
            error: {
              code: ErrorCodes.INVALID_CREDENTIALS,
              message: 'Unable to verify MFA at this time',
            },
          });
          return;
        }

        // 3. Explicitly load user's secretEnc and recovery hashes
        const userWithMfa = await User.findById(user._id).select(
          '+mfa.secretEnc +mfa.recoveryCodeHashes',
        );

        let isSuccess = false;
        let isRecoveryCode = false;
        const trimmedCode = code.trim();
        const isTotp = /^\d{6}$/.test(trimmedCode);

        if (isTotp) {
          // TOTP verification
          if (userWithMfa?.mfa?.secretEnc) {
            try {
              const secret = decryptAes256Gcm(
                userWithMfa.mfa.secretEnc,
                env.MFA_ENCRYPTION_KEY,
                String(user._id),
              );

              const verifyResult = mfaLib.verifyTotp(secret, trimmedCode);
              if (verifyResult.valid && typeof verifyResult.timeStep === 'number') {
                const currentStep = verifyResult.timeStep;

                // Conditional write for replay protection ($or [0, null, {$lt: step}])
                const updatedUser = await User.findOneAndUpdate(
                  mongoose.trusted({
                    _id: user._id,
                    $or: [
                      { 'mfa.lastAcceptedTimeStep': 0 },
                      { 'mfa.lastAcceptedTimeStep': null },
                      mongoose.trusted({
                        'mfa.lastAcceptedTimeStep': mongoose.trusted({ $lt: currentStep }),
                      }),
                    ],
                  }),
                  {
                    $set: {
                      'mfa.lastAcceptedTimeStep': currentStep,
                      'mfa.failedAttempts': 0,
                      'mfa.lockedUntil': null,
                      'mfa.lastFailureAt': null,
                      lastLoginAt: now,
                    },
                  },
                  { returnDocument: 'after' },
                );

                if (updatedUser) {
                  isSuccess = true;
                }
              }
            } catch {
              // Ignore decryption errors, count as failure
            }
          }
        } else {
          // Recovery code verification
          isRecoveryCode = true;
          const normalized = normalizeRecoveryCode(trimmedCode);
          const codeHmac = mfaLib.hashRecoveryCode(normalized, env.RECOVERY_CODE_HMAC_KEY);

          // Atomic consumption via $pull
          const updatedUser = await User.findOneAndUpdate(
            {
              _id: user._id,
              'mfa.recoveryCodeHashes': codeHmac,
            },
            {
              $pull: { 'mfa.recoveryCodeHashes': codeHmac },
              $set: {
                'mfa.failedAttempts': 0,
                'mfa.lockedUntil': null,
                'mfa.lastFailureAt': null,
                lastLoginAt: now,
              },
            },
            { returnDocument: 'after' },
          );

          if (updatedUser) {
            isSuccess = true;
            // SEC-011: alert user on recovery code use asynchronously
            void mailer
              .sendRecoveryCodeUsedAlert({ targetEmail: user.email })
              .catch((err) => {
                if (env.NODE_ENV === 'test') {
                  logger.error({ err, to: user.email }, 'Failed to dispatch recovery code used alert email');
                } else {
                  const errorDetails =
                    err instanceof Error
                      ? { message: err.message, name: err.name }
                      : { message: String(err), name: 'Error' };
                  logger.error(
                    { err: errorDetails, recipientCount: 1 },
                    'Failed to dispatch recovery code used alert email',
                  );
                }
              });
          }
        }

        if (!isSuccess) {
          // Send alert email asynchronously when hitting exactly 5 failed attempts
          if (updatedUserRaw.mfa?.failedAttempts === 5) {
            void mailer
              .sendMfaFailureAlert({ targetEmail: user.email })
              .catch((err) => {
                if (env.NODE_ENV === 'test') {
                  logger.error({ err, to: user.email }, 'Failed to dispatch MFA failure alert email');
                } else {
                  const errorDetails =
                    err instanceof Error
                      ? { message: err.message, name: err.name }
                      : { message: String(err), name: 'Error' };
                  logger.error(
                    { err: errorDetails, recipientCount: 1 },
                    'Failed to dispatch MFA failure alert email',
                  );
                }
              });
          }

          if (updatedSession.mfaAttempts >= 5) {
            await session.deleteOne();
            clearSessionCookie(res, env);
            await logAuditEvent({
              actor: user._id as Types.ObjectId,
              action: isRecoveryCode ? 'auth.recovery_code_failure' : 'auth.mfa_failure',
              entityType: 'User',
              entityId: String(user._id),
              ipHash,
              userAgent,
            });
            res.status(401).json({
              error: {
                code: ErrorCodes.UNAUTHENTICATED,
                message: 'Session terminated',
              },
            });
            return;
          }

          await logAuditEvent({
            actor: user._id as Types.ObjectId,
            action: isRecoveryCode ? 'auth.recovery_code_failure' : 'auth.mfa_failure',
            entityType: 'User',
            entityId: String(user._id),
            ipHash,
            userAgent,
          });

          res.status(401).json({
            error: {
              code: ErrorCodes.INVALID_CREDENTIALS,
              message: isRecoveryCode ? 'Invalid or already used recovery code' : 'Invalid MFA code',
            },
          });
          return;
        }

        // Successful verification: promote session to authenticated and regenerate session ID (SEC-007)
        const newSessionToken = await promoteSessionToAuthenticated(session);
        setSessionCookie(res, newSessionToken, env);

        await logAuditEvent({
          actor: user._id as Types.ObjectId,
          action: isRecoveryCode ? 'auth.recovery_code_success' : 'auth.mfa_success',
          entityType: 'User',
          entityId: String(user._id),
          ipHash,
          userAgent,
        });

        const refreshedUser = await User.findById(user._id);
        res.status(200).json({
          success: true,
          user: toSafeUser(refreshedUser!),
        });
      } catch (err) {
        logger.error({ err }, 'MFA verification unhandled error');
        next(err);
      }
    },
  );

  /**
   * POST /admin/auth/accept-invite
   * Accepts invitation token, sets user password, and transitions straight into pending_enrollment (SEC-001).
   */
  router.post(
    '/accept-invite',
    strictAuthLimiter,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = AcceptInviteRequestSchema.safeParse(req.body);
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

        const { token, name, password } = parseResult.data;
        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);
        const userAgent = req.get('user-agent') || '';

        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        const now = new Date();

        const user = await User.findOne(
          mongoose.trusted({
            'invite.tokenHash': tokenHash,
            'invite.expiresAt': mongoose.trusted({ $gt: now }),
          }),
        );

        if (!user) {
          res.status(401).json({
            error: {
              code: ErrorCodes.INVALID_CREDENTIALS,
              message: 'Invalid or expired invitation token',
            },
          });
          return;
        }

        // Validate password against policy
        const policyResult = validatePasswordAgainstPolicy(password, {
          email: user.email,
          name,
        });

        if (!policyResult.valid) {
          res.status(400).json({
            error: {
              code: ErrorCodes.INVALID_PASSWORD,
              message: policyResult.error || 'Password does not meet requirements',
            },
          });
          return;
        }

        // Hash new password
        const passwordHash = await hashPassword(password, undefined, rawIp);

        // Atomically consume invite token and update user
        const updatedUser = await User.findOneAndUpdate(
          mongoose.trusted({
            _id: user._id,
            'invite.tokenHash': tokenHash,
            'invite.expiresAt': mongoose.trusted({ $gt: now }),
          }),
          {
            $set: {
              name: name.trim(),
              passwordHash,
              passwordChangedAt: now,
            },
            $unset: {
              invite: 1, // Single use, consumed atomically
            },
          },
          { returnDocument: 'after' },
        );

        if (!updatedUser) {
          res.status(401).json({
            error: {
              code: ErrorCodes.INVALID_CREDENTIALS,
              message: 'Invitation token was already consumed',
            },
          });
          return;
        }

        // Establish pending_enrollment session directly
        const { sessionToken } = await createSession({
          userId: updatedUser._id as Types.ObjectId,
          stage: 'pending_enrollment',
          ipHash,
          userAgent,
        });

        setSessionCookie(res, sessionToken, env, 10 * 60 * 1000);

        await logAuditEvent({
          actor: updatedUser._id as Types.ObjectId,
          action: 'auth.invite_accepted',
          entityType: 'User',
          entityId: String(updatedUser._id),
          ipHash,
          userAgent,
        });

        res.status(200).json({
          stage: 'pending_enrollment',
          mfaEnrollmentRequired: true,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /admin/auth/logout
   * Destroys server-side session and clears cookie (SEC-007).
   */
  router.post(
    '/logout',
    lenientAuthLimiter,
    requireAnySession,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const session = req.session!;
        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

        await session.deleteOne();
        clearSessionCookie(res, env);

        await logAuditEvent({
          actor: req.user?._id ? (req.user._id as Types.ObjectId) : null,
          action: 'auth.logout',
          entityType: 'Session',
          entityId: session.publicId,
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
   * GET /admin/auth/me
   * Returns current authenticated user (SEC-021).
   */
  router.get('/me', lenientAuthLimiter, requireAuth, (req: Request, res: Response): void => {
    const safeUser = toSafeUser(req.user!);
    res.status(200).json(SafeUserSchema.parse(safeUser));
  });

  /**
   * GET /admin/auth/csrf
   * Returns session-bound CSRF token (SEC-008).
   */
  router.get('/csrf', lenientAuthLimiter, requireAnySession, (req: Request, res: Response): void => {
    const csrfToken = computeCsrfToken(req.session!.sessionIdHash, req.session!.userId, env.SESSION_SECRET);
    res.status(200).json({ csrfToken });
  });

  /**
   * GET /admin/auth/sessions
   * Lists active sessions for current user with publicId (SEC-007).
   */
  router.get(
    '/sessions',
    lenientAuthLimiter,
    requireAuth,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const sessions = await listUserSessions(req.user!._id as Types.ObjectId, req.session!.sessionIdHash);
        res.status(200).json({ sessions });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * DELETE /admin/auth/sessions/:publicId
   * Revokes a session by publicId (SEC-007).
   */
  router.delete(
    '/sessions/:publicId',
    lenientAuthLimiter,
    requireAuth,
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const publicIdParam = req.params.publicId;
        if (!publicIdParam || typeof publicIdParam !== 'string') {
          res.status(400).json({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: 'Invalid session ID parameter',
            },
          });
          return;
        }

        const currentSession = req.session!;
        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

        if (publicIdParam === currentSession.publicId) {
          // Revoking current session -> logout
          await currentSession.deleteOne();
          clearSessionCookie(res, env);

          await logAuditEvent({
            actor: req.user!._id as Types.ObjectId,
            action: 'auth.session_revoked_self',
            entityType: 'Session',
            entityId: currentSession.publicId,
            ipHash,
            userAgent: req.get('user-agent'),
          });

          res.status(200).json({ success: true, loggedOut: true });
          return;
        }

        const revoked = await revokeSessionByPublicId(req.user!._id as Types.ObjectId, publicIdParam);
        if (!revoked) {
          res.status(404).json({
            error: {
              code: ErrorCodes.NOT_FOUND,
              message: 'Session not found',
            },
          });
          return;
        }

        await logAuditEvent({
          actor: req.user!._id as Types.ObjectId,
          action: 'auth.session_revoked',
          entityType: 'Session',
          entityId: publicIdParam,
          ipHash,
          userAgent: req.get('user-agent'),
        });

        res.status(200).json({ success: true, loggedOut: false });
      } catch (err) {
        next(err);
      }
    },
  );

  /**
   * POST /admin/auth/change-password
   * Changes user password. Requires currentPassword re-authentication.
   * Tracks failed currentPassword attempts; destroys session on 3 consecutive failures (SEC-009, SEC-010).
   * Sends security alert email (SEC-011).
   */
  router.post(
    '/change-password',
    strictAuthLimiter,
    requireAuth,
    requireCsrfToken,
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const parseResult = ChangePasswordRequestSchema.safeParse(req.body);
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

        const { currentPassword, newPassword } = parseResult.data;
        const user = await User.findById(req.user!._id);
        if (!user) {
          res.status(401).json({
            error: {
              code: ErrorCodes.UNAUTHENTICATED,
              message: 'User not found',
            },
          });
          return;
        }
        const rawIp = getClientIp(req);
        const ipHash = hashIp(rawIp, env.IP_HASH_SALT);

        // 1. Verify current password
        const isCurrentValid = await verifyPassword(currentPassword, user.passwordHash, rawIp);
        if (!isCurrentValid) {
          const currentFailures = (user.failedPasswordReauthCount || 0) + 1;
          user.failedPasswordReauthCount = currentFailures;

          if (currentFailures >= 3) {
            // Destroy session immediately after 3 failures
            await req.session!.deleteOne();
            clearSessionCookie(res, env);
            await user.save();

            await logAuditEvent({
              actor: user._id as Types.ObjectId,
              action: 'auth.reauth_failed_max',
              entityType: 'User',
              entityId: String(user._id),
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

          await user.save();
          res.status(400).json({
            error: {
              code: ErrorCodes.INVALID_CURRENT_PASSWORD,
              message: 'Current password is incorrect',
            },
          });
          return;
        }

        // Reset reauth counter on success
        user.failedPasswordReauthCount = 0;

        // 2. Validate new password against policy
        const validation = validatePasswordAgainstPolicy(newPassword, {
          email: user.email,
          name: user.name,
        });

        if (!validation.valid) {
          res.status(400).json({
            error: {
              code: ErrorCodes.INVALID_PASSWORD,
              message: validation.error || 'Password does not meet requirements',
            },
          });
          return;
        }

        // 3. Hash new password and update user
        const newHash = await hashPassword(newPassword, undefined, rawIp);
        user.passwordHash = newHash;
        user.passwordChangedAt = new Date();
        await user.save();

        // 4. Invalidate all OTHER sessions of the user (SEC-010)
        await revokeOtherUserSessions(user._id as Types.ObjectId, req.session!.sessionIdHash);

        // 5. Regenerate current session ID (SEC-007)
        const newToken = await regenerateSessionToken(req.session!);
        setSessionCookie(res, newToken, env);

        // 6. Record audit log
        await logAuditEvent({
          actor: user._id as Types.ObjectId,
          action: 'auth.password_changed',
          entityType: 'User',
          entityId: String(user._id),
          ipHash,
          userAgent: req.get('user-agent'),
        });

        // 7. SEC-011: Dispatches plain text alert email asynchronously without blocking HTTP response
        mailer.sendPasswordChangedAlert({ targetEmail: user.email }).catch((err) => {
          logger.error({ err }, 'Failed to send password changed alert email');
        });

        res.status(200).json({ success: true });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
