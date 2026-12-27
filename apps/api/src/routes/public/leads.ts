import { Router, type Request, type Response, type NextFunction } from 'express';
import mongoose from 'mongoose';
import {
  ErrorCodes,
  PublicLeadSubmissionSchema,
  type PublicLeadSubmission,
  SiteNotificationsSettingSchema,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { validate } from '../../middleware/validate.js';
import {
  createLeadRateLimiter,
  computeLeadFingerprintKey,
  claimLeadFingerprint,
  releaseLeadFingerprint,
} from '../../middleware/leadRateLimiter.js';
import { getClientIp } from '../../lib/clientIp.js';
import { hashIp } from '../../lib/crypto.js';
import { logger } from '../../lib/logger.js';
import { Lead, computeLeadExpiresAt } from '../../models/Lead.js';
import { Service } from '../../models/Service.js';
import { Setting } from '../../models/Setting.js';
import {
  type CaptchaVerifier,
  CloudflareCaptchaVerifier,
  CaptchaUnavailableError,
} from '../../services/captcha.js';
import { mailer } from '../../services/mailer.js';

export interface PublicLeadsRouterOptions {
  env: Env;
  captchaVerifier?: CaptchaVerifier;
  now?: () => Date;
  hourLimit?: number;
  dayLimit?: number;
}

function sanitizeUserAgent(rawHeader: string | undefined): string {
  if (!rawHeader) return 'unknown';
  const cleaned = rawHeader
    .split('')
    .filter((c) => {
      const code = c.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('')
    .trim();
  if (cleaned.length === 0) return 'unknown';
  return cleaned.slice(0, 200);
}

export function createPublicLeadsRouter(options: PublicLeadsRouterOptions): Router {
  const router = Router();
  const env = options.env;
  const captchaVerifier =
    options?.captchaVerifier ??
    new CloudflareCaptchaVerifier({
      secretKey: env.TURNSTILE_SECRET_KEY,
      timeoutMs: env.TURNSTILE_TIMEOUT_MS,
      nodeEnv: env.NODE_ENV,
      webOrigin: env.WEB_ORIGIN,
    });

  // D4: strict body validation (400) -> persistent rate limit (429) -> handler
  router.post(
    '/',
    validate({ body: PublicLeadSubmissionSchema }),
    createLeadRateLimiter({
      env,
      now: options?.now,
      hourLimit: options?.hourLimit,
      dayLimit: options?.dayLimit,
    }),
    async (req: Request, res: Response, next: NextFunction) => {
      const body = req.body as PublicLeadSubmission;

      // 1. Honeypot check (silent 201)
      if (typeof body.website === 'string' && body.website.trim().length > 0) {
        return res.status(201).json({ data: { received: true } });
      }

      // 2. Turnstile verification (400 CAPTCHA_FAILED or 503 SERVICE_UNAVAILABLE)
      try {
        const captchaResult = await captchaVerifier.verify(body.turnstileToken);
        if (!captchaResult.ok) {
          return res.status(400).json({
            error: {
              code: ErrorCodes.CAPTCHA_FAILED,
              message: 'CAPTCHA verification failed',
            },
          });
        }
      } catch (err) {
        if (err instanceof CaptchaUnavailableError) {
          return res.status(503).json({
            error: {
              code: ErrorCodes.SERVICE_UNAVAILABLE,
              message: 'CAPTCHA verification service unavailable',
            },
          });
        }
        return next(err);
      }

      // 3. Published-service lookup (400, byte-identical for draft and unknown)
      let serviceDoc: { _id: mongoose.Types.ObjectId; title: string } | null = null;
      if (body.serviceSlug) {
        const found = await Service.findOne({
          slug: body.serviceSlug,
          status: 'published',
        })
          .select('_id title')
          .lean();

        if (!found) {
          return res.status(400).json({
            error: {
              code: ErrorCodes.VALIDATION_ERROR,
              message: 'Invalid service selected',
            },
          });
        }
        serviceDoc = found as unknown as { _id: mongoose.Types.ObjectId; title: string };
      }

      // 4. Duplicate check (silent 201)
      const now = options?.now ? options.now() : new Date();
      const dupKey = computeLeadFingerprintKey(body.email, body.message, env.THROTTLE_SALT);
      const claimed = await claimLeadFingerprint(dupKey, now);
      if (!claimed) {
        return res.status(201).json({ data: { received: true } });
      }

      // 5. Save lead document (explicit field whitelist)
      let leadDoc;
      try {
        const clientIp = getClientIp(req);
        const userAgent = sanitizeUserAgent(req.get('user-agent'));
        const ipHash = hashIp(clientIp, env.IP_HASH_SALT);

        leadDoc = await Lead.create({
          name: body.name,
          email: body.email,
          company: body.company ?? null,
          phone: body.phone ?? null,
          interestCategory: body.interestCategory,
          service: serviceDoc ? serviceDoc._id : null,
          serviceTitleSnapshot: serviceDoc ? serviceDoc.title : null,
          message: body.message,
          consent: {
            accepted: true,
            at: now,
            policyVersion: env.PRIVACY_POLICY_VERSION,
          },
          status: 'new',
          notes: [],
          source: {
            // D1: derived ONLY from serviceSlug: "/services/<slug>" or "/contact". Never Referer.
            page: body.serviceSlug ? `/services/${body.serviceSlug}` : '/contact',
            ipHash,
            userAgent,
          },
          expiresAt: computeLeadExpiresAt(now, env.LEAD_RETENTION_MONTHS),
        });
      } catch (err) {
        // If save fails: release duplicate key, then pass error to next(err) (500)
        await releaseLeadFingerprint(dupKey).catch(() => {});
        return next(err);
      }

      // 6. Non-blocking notification email
      void (async () => {
        try {
          let recipients: string[] = [env.LEAD_NOTIFY_TO];
          const notifSetting = await Setting.findOne({ key: 'site.notifications' }).lean();
          if (notifSetting && notifSetting.value) {
            const parsed = SiteNotificationsSettingSchema.safeParse(notifSetting.value);
            if (parsed.success && parsed.data.leadRecipients.length > 0) {
              recipients = parsed.data.leadRecipients;
            }
          }
          await mailer.sendLeadNotification(leadDoc, recipients);
        } catch {
          // Never log lead body, email, or PII (SEC-071)
          logger.error({ subject: 'New website enquiry' }, 'Failed to dispatch lead notification email');
        }
      })();

      // 7. Success response
      return res.status(201).json({ data: { received: true } });
    },
  );

  return router;
}
