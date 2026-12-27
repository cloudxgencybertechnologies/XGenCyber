import type { Request, Response, NextFunction } from 'express';
import mongoose, { type Types } from 'mongoose';
import {
  ErrorCodes,
  IdParamSchema,
  CreateTestimonialSchema,
  UpdateTestimonialSchema,
  MAX_FEATURED_TESTIMONIALS,
  validateTestimonialPublishReadiness,
} from '@site/shared';
import type { Env } from '../../config/env.js';
import { Testimonial } from '../../models/Testimonial.js';
import { Service } from '../../models/Service.js';
import {
  buildTestimonialRevalidationPaths,
  type RevalidationClient,
} from '../../services/revalidate.js';
import { logAuditEvent } from '../../services/audit.js';
import { hashIp } from '../../lib/crypto.js';
import { getClientIp } from '../../lib/clientIp.js';
import { toAdminTestimonial } from '../../lib/testimonialMappers.js';

export async function handleCreateTestimonial(
  req: Request,
  res: Response,
  next: NextFunction,
  env: Env,
  revalidationClient: RevalidationClient,
): Promise<void> {
  try {
    const parseResult = CreateTestimonialSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Validation failed',
          details: parseResult.error.format(),
        },
      });
      return;
    }

    const input = parseResult.data;

    if (input.relatedServiceSlug) {
      const serviceExists = await Service.findOne({ slug: input.relatedServiceSlug });
      if (!serviceExists) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: `Related service '${input.relatedServiceSlug}' does not exist`,
          },
        });
        return;
      }
    }

    if (input.featured && input.status === 'published') {
      const featuredCount = await Testimonial.countDocuments({ status: 'published', featured: true });
      if (featuredCount >= MAX_FEATURED_TESTIMONIALS) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: `Cannot have more than ${MAX_FEATURED_TESTIMONIALS} featured published testimonials at once.`,
          },
        });
        return;
      }
    }

    const publishedAt = input.status === 'published' ? new Date() : null;
    const created = await Testimonial.create({
      ...input,
      publishedAt,
    });

    await logAuditEvent({
      action: 'testimonial_create',
      actor: (req.user?._id as Types.ObjectId) || null,
      entityType: 'testimonial',
      entityId: created._id.toString(),
      ipHash: hashIp(getClientIp(req), env.SESSION_SECRET),
      userAgent: req.headers['user-agent'] || 'unknown',
    });

    if (created.status === 'published') {
      await revalidationClient.revalidate(buildTestimonialRevalidationPaths());
    }

    res.status(201).json({ data: toAdminTestimonial(created) });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateTestimonial(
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

    const parseResult = UpdateTestimonialSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        error: {
          code: ErrorCodes.VALIDATION_ERROR,
          message: 'Validation failed',
          details: parseResult.error.format(),
        },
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

    const input = parseResult.data;

    if (input.relatedServiceSlug) {
      const serviceExists = await Service.findOne({ slug: input.relatedServiceSlug });
      if (!serviceExists) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: `Related service '${input.relatedServiceSlug}' does not exist`,
          },
        });
        return;
      }
    }

    const targetFeatured = input.featured !== undefined ? input.featured : item.featured;
    const targetStatus = input.status !== undefined ? input.status : item.status;

    if (targetFeatured && targetStatus === 'published') {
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

    if (targetStatus === 'published') {
      const mergedData = {
        quote: input.quote !== undefined ? input.quote : item.quote,
        authorName: input.authorName !== undefined ? input.authorName : item.authorName,
        authorRole: input.authorRole !== undefined ? input.authorRole : item.authorRole,
        organization: input.organization !== undefined ? input.organization : item.organization,
        anonymous: input.anonymous !== undefined ? input.anonymous : item.anonymous,
        permissionConfirmed: input.permissionConfirmed !== undefined ? input.permissionConfirmed : item.permissionConfirmed,
        permissionNote: input.permissionNote !== undefined ? input.permissionNote : item.permissionNote,
      };
      const readiness = validateTestimonialPublishReadiness(mergedData);
      if (!readiness.ready) {
        res.status(400).json({
          error: {
            code: ErrorCodes.VALIDATION_ERROR,
            message: readiness.errors.join(' '),
          },
        });
        return;
      }
    }

    const wasPublished = item.status === 'published';
    const changes: Array<{ field: string; from?: unknown; to?: unknown }> = [];
    const docObj = item.toObject() as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(input)) {
      const prevVal = docObj[key];
      if (JSON.stringify(prevVal) !== JSON.stringify(value)) {
        changes.push({ field: key, from: prevVal, to: value });
      }
    }

    Object.assign(item, input);

    if (item.status === 'published' && !item.publishedAt) {
      item.publishedAt = new Date();
    } else if (item.status === 'draft') {
      item.publishedAt = null;
    }

    await item.save();

    await logAuditEvent({
      action: 'testimonial_update',
      actor: (req.user?._id as Types.ObjectId) || null,
      entityType: 'testimonial',
      entityId: item._id.toString(),
      changes,
      ipHash: hashIp(getClientIp(req), env.SESSION_SECRET),
      userAgent: req.headers['user-agent'] || 'unknown',
    });

    if (wasPublished || item.status === 'published') {
      await revalidationClient.revalidate(buildTestimonialRevalidationPaths());
    }

    res.status(200).json({ data: toAdminTestimonial(item) });
  } catch (err) {
    next(err);
  }
}

export async function handleDeleteTestimonial(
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

    const wasPublished = item.status === 'published';
    await item.deleteOne();

    await logAuditEvent({
      action: 'testimonial_delete',
      actor: (req.user?._id as Types.ObjectId) || null,
      entityType: 'testimonial',
      entityId: paramResult.data.id,
      ipHash: hashIp(getClientIp(req), env.SESSION_SECRET),
      userAgent: req.headers['user-agent'] || 'unknown',
    });

    if (wasPublished) {
      await revalidationClient.revalidate(buildTestimonialRevalidationPaths());
    }

    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}
