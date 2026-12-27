import type { Request, Response, NextFunction } from 'express';
import mongoose, { type Types } from 'mongoose';
import {
  ErrorCodes,
  IdParamSchema,
  MAX_FEATURED_TESTIMONIALS,
  validateTestimonialPublishReadiness,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Testimonial } from '../../models/Testimonial.js';
import {
  buildTestimonialRevalidationPaths,
  type RevalidationClient,
} from '../../services/revalidate.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { toAdminTestimonial } from '../../lib/testimonialMappers.js';

export async function handlePublishTestimonial(
  req: Request,
  res: Response,
  next: NextFunction,
  env: Env,
  revalidationClient: RevalidationClient,
): Promise<void> {
  try {
    const paramResult = IdParamSchema.safeParse(req.params);
    if (!paramResult.success) {
      res.status(400).json({
        error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' },
      });
      return;
    }

    const item = await Testimonial.findById(paramResult.data.id);
    if (!item) {
      res.status(404).json({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Testimonial not found' },
      });
      return;
    }

    const readiness = validateTestimonialPublishReadiness(item);
    if (!readiness.ready) {
      res.status(400).json({
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: readiness.errors.join(' '),
        },
      });
      return;
    }

    if (item.featured) {
      const otherFeatured = await Testimonial.countDocuments({
        _id: mongoose.trusted({ $ne: item._id }),
        status: 'published',
        featured: true,
      });
      if (otherFeatured >= MAX_FEATURED_TESTIMONIALS) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: `Cannot have more than ${MAX_FEATURED_TESTIMONIALS} featured published testimonials at once.`,
          },
        });
        return;
      }
    }

    item.status = 'published';
    item.publishedAt = new Date();
    await item.save();

    await logAuditEvent({
      action: 'testimonial_publish',
      actor: (req.user?._id as Types.ObjectId) || null,
      entityType: 'testimonial',
      entityId: item._id.toString(),
      ipHash: hashIp(getClientIp(req), env.SESSION_SECRET),
      userAgent: req.headers['user-agent'] || 'unknown',
    });

    await revalidationClient.revalidate(buildTestimonialRevalidationPaths());
    res.status(200).json({ data: toAdminTestimonial(item) });
  } catch (err) {
    next(err);
  }
}

export async function handleUnpublishTestimonial(
  req: Request,
  res: Response,
  next: NextFunction,
  env: Env,
  revalidationClient: RevalidationClient,
): Promise<void> {
  try {
    const paramResult = IdParamSchema.safeParse(req.params);
    if (!paramResult.success) {
      res.status(400).json({
        error: { code: ErrorCodes.VALIDATION_ERROR, message: 'Invalid ID format' },
      });
      return;
    }

    const item = await Testimonial.findById(paramResult.data.id);
    if (!item) {
      res.status(404).json({
        error: { code: ErrorCodes.NOT_FOUND, message: 'Testimonial not found' },
      });
      return;
    }

    item.status = 'draft';
    item.publishedAt = null;
    await item.save();

    await logAuditEvent({
      action: 'testimonial_unpublish',
      actor: (req.user?._id as Types.ObjectId) || null,
      entityType: 'testimonial',
      entityId: item._id.toString(),
      ipHash: hashIp(getClientIp(req), env.SESSION_SECRET),
      userAgent: req.headers['user-agent'] || 'unknown',
    });

    await revalidationClient.revalidate(buildTestimonialRevalidationPaths());
    res.status(200).json({ data: toAdminTestimonial(item) });
  } catch (err) {
    next(err);
  }
}
